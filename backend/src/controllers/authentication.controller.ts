import pool from '../config/db.ts';
import bcryptjs from 'bcryptjs';
import jsonwebtoken from 'jsonwebtoken';
import dotenv from 'dotenv';
import type { CookieOptions, Request, Response } from 'express';
import type { SignOptions } from 'jsonwebtoken';
import moment from 'moment-timezone';
import { enviarMailVerificacion } from '../utils/mail.service.ts';
import { validateRegistration, validateLogin } from '../validators/validators.ts';
import { serializeUserPublic } from '../utils/serializeUserPublic.ts';
import { getJwtSecret } from '../config/jwt.ts';
import type { UserRow } from '../types/db.ts';

export interface RegisterBody {
    email?: string;
    user?: string;
    password?: string;
    telefono?: string;
    name?: string;
    lastname?: string;
}

export interface LoginBody {
    username?: string;
    password?: string;
}

/** Contenido del token que va en el enlace de verificación de correo. */
interface VerificationToken {
    user?: string;
}

// JWT_EXPIRATION admite números (segundos) o textos tipo "1d" / "2h".
const jwtSignOptions = (): SignOptions => ({
    expiresIn: process.env.JWT_EXPIRATION as SignOptions['expiresIn']
});


dotenv.config();

const tokenVigente = (token: string | null): boolean => {
    try {
        jsonwebtoken.verify(token ?? '', getJwtSecret());
        return true;
    } catch {
        return false;
    }
};

/**
 * Registro de usuario
 */
export async function register(req: Request<object, unknown, RegisterBody>, res: Response) {
    try {
        const { email, user, password, telefono, name, lastname } = req.body;
        const validation = validateRegistration({ email, user, password });

        if (!validation.ok) {
            return res.status(400).send({ status: "Error", message: validation.errors.join('. ') });
        }

        // validateRegistration ya garantizó que email, user y password existen.
        const correo = (email as string).trim().toLowerCase();
        const usuario = (user as string).trim();
        const clave = password as string;

        // Verificar si el correo o el nombre de usuario ya existen
        const { rows: existentes } = await pool.query<UserRow>(
            'SELECT * FROM goldenmessages.users WHERE LOWER(TRIM(email)) = $1 OR LOWER(TRIM(username)) = LOWER($2)',
            [correo, usuario]
        );
        // Un registro con este correo que nunca se confirmó no bloquea la cuenta para siempre.
        const pendiente = existentes.find((u) => u.email.trim().toLowerCase() === correo && !u.verificado);
        const ocupado = existentes.find((u) => u !== pendiente);
        if (ocupado) {
            const message = ocupado.email.trim().toLowerCase() === correo
                ? "El correo ya está registrado"
                : "El nombre de usuario ya está registrado";
            return res.status(409).send({ status: "Error", message });
        }
        // Mientras su enlace siga vigente, solo lo repite quien conoce la contraseña: si no,
        // otra persona podría cambiar los datos de una cuenta que está por confirmarse.
        if (pendiente && tokenVigente(pendiente.token_verificacion) && !(await bcryptjs.compare(clave, pendiente.password_hash))) {
            return res.status(409).send({
                status: "Error",
                message: "Este correo ya tiene un registro sin confirmar. Revisa tu bandeja de entrada o inténtalo más tarde."
            });
        }

        // Hashear la contraseña
        const hashedPassword = await bcryptjs.hash(clave, 10);

        // Generar token de verificación
        const tokenVerificacion = jsonwebtoken.sign({ user: usuario }, getJwtSecret(), jwtSignOptions());

        // Enviar correo de verificación (Resend devuelve { data, error }, no accepted[])
        const mail = await enviarMailVerificacion(correo, tokenVerificacion);
        if (mail?.error || !mail?.data?.id) {
            console.error("Error enviando email de verificación:", mail?.error || mail);
            return res.status(500).send({ status: "Error", message: "Error enviando email de verificación" });
        }

        const datos = [correo, usuario, hashedPassword, tokenVerificacion, telefono, name?.trim(), lastname?.trim()];
        if (pendiente) {
            await pool.query(`
                UPDATE goldenmessages.users
                SET email = $1, username = $2, password_hash = $3, token_verificacion = $4, telefono = $5, name = $6, last_name = $7
                WHERE id = $8 AND verificado = false
            `, [...datos, pendiente.id]);
        } else {
            // Insertar el nuevo usuario (id_role = 2 → usuario normal; 1 es administrador)
            await pool.query(`
                INSERT INTO goldenmessages.users (email, username, password_hash, verificado, token_verificacion, telefono, name, last_name, id_role)
                VALUES ($1, $2, $3, false, $4, $5, $6, $7, 2)
            `, datos);
        }

        res.send({ status: "ok", message: "Usuario registrado correctamente. Por favor, revisa tu correo para confirmar tu cuenta.", redirect: "/" });
    } catch (error) {
        if ((error as { code?: string }).code === '23505') { // otro registro igual llegó a la vez
            return res.status(409).send({ status: "Error", message: "El correo o el nombre de usuario ya está registrado" });
        }
        console.error("Error en register:", error);
        res.status(500).send({ status: "Error", message: "Error interno del servidor" });
    }
}

/**
 * Inicio de sesión
 */
export async function login(req: Request<object, unknown, LoginBody>, res: Response) {
    try {
        const { username, password } = req.body;
        const validation = validateLogin({ username, password });

        if (!validation.ok) {
            return res.status(400).send({ status: "Error", message: validation.errors.join('. ') });
        }

        // Buscar usuario. El móvil suele poner mayúscula inicial o un espacio al final: se
        // acepta sin distinguir mayúsculas, con prioridad para el que coincide exactamente.
        const resultado = await pool.query<UserRow>(
            `SELECT * FROM goldenmessages.users WHERE LOWER(TRIM(username)) = LOWER($1)
             ORDER BY username = $1 DESC, id LIMIT 1`,
            [username!.trim()]
        );
        const usuario = resultado.rows[0];

                // Verificar credenciales
        if (!usuario || !(await bcryptjs.compare(password ?? '', usuario.password_hash))) {
            return res.status(401).send({ 
                status: "Error", 
                message: "Usuario o contraseña incorrectos" 
            });
        }

        // 🔒 Verificar si la cuenta está activada (campo verificado)
        if (!usuario.verificado) {
            return res.status(403).send({
                status: "Error",
                message: "Tu cuenta aún no está verificada. Por favor revisa tu correo."
            });
        }

        // Generar token JWT
        const token = jsonwebtoken.sign(
            { id: usuario.id, username: usuario.username },
            getJwtSecret(),
            jwtSignOptions()
        );

        // Configurar cookie segura.
        const cookieOption: CookieOptions = {
            expires: new Date(Date.now() + Number(process.env.JWT_COOKIE_EXPIRES || 60) * 60 * 1000),
            path: "/",
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            maxAge: Number(process.env.JWT_COOKIE_EXPIRES || 60) * 60 * 1000
        };

        // Guardar cookie
        res.cookie("jwt", token, cookieOption);

        // Registrar sesión
        // req.ip ya respeta "trust proxy"; leer X-Forwarded-For a mano permite falsear la IP.
        const ipInicio = req.ip;
        const dispositivoNavegador = req.get('User-Agent');
        const fechaInicioLocal = moment().tz('America/Bogota').format('YYYY-MM-DD HH:mm:ss');
        const estadoSesion = "Activa";

        const sessionData = await pool.query<{ id_sesion: number }>(`
            INSERT INTO goldenmessages.registros_de_sesion (id_usuario, fecha_hora_inicio, ip_inicio, dispositivo_navegador, estado_sesion)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id_sesion;
        `, [usuario.id, fechaInicioLocal, ipInicio, dispositivoNavegador, estadoSesion]);

        // Respuesta final
        res.send({
            status: "ok",
            message: "Inicio de sesión exitoso",
            redirect: "/admin",
            usuario: {
                ...serializeUserPublic(usuario),
                id_sesion: sessionData.rows[0].id_sesion
            }
        });
    } catch (error) {
        console.error("Error en login:", error);
        res.status(500).send({ status: "Error", message: "Error interno del servidor" });
    }
}

export function logout(req: Request, res: Response) {
    res.clearCookie("jwt", {
        path: "/",
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production'
    });

    if (req.method === "GET") {
        return res.redirect("/login");
    }

    return res.json({ status: "ok", message: "Sesión cerrada", redirect: "/login" });
}




export async function verificarCuenta(req: Request<{ token?: string }>, res: Response) {
    try {
        const token = req.params.token;

        if (!token) {
            console.log("No se recibió un token.");
            return res.redirect('/login?verified=0');
        }

        let decodificada: string | VerificationToken;
        try {
            decodificada = jsonwebtoken.verify(token, getJwtSecret()) as string | VerificationToken;
        } catch (error) {
            console.warn('Token de verificación inválido o expirado:', (error as Error).message);
            return res.redirect('/login?verified=0');
        }

        if (!decodificada || typeof decodificada === 'string' || !decodificada.user) {
            console.log("Error en el token decodificado.");
            return res.redirect('/login?verified=0');
        }

        const { rows: usuarios } = await pool.query<UserRow>(
            'SELECT * FROM goldenmessages.users WHERE token_verificacion = $1',
            [token]
        );

        if (usuarios.length === 0) {
            // Segundo clic en el mismo enlace: si la cuenta ya se verificó, todo está en orden.
            const { rows } = await pool.query<Pick<UserRow, 'id'>>(
                'SELECT id FROM goldenmessages.users WHERE username = $1 AND verificado = true',
                [decodificada.user]
            );
            return res.redirect(`/login?verified=${rows.length > 0 ? 1 : 0}`);
        }

        const usuario = usuarios[0];

        await pool.query(
            'UPDATE goldenmessages.users SET verificado = true, token_verificacion = NULL WHERE id = $1',
            [usuario.id]
        );

        return res.redirect('/login?verified=1');
    } catch (err) {
        console.error("Error en verificarCuenta:", err);
        return res.redirect('/login?verified=0');
    }
}
