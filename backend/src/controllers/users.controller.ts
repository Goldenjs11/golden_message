import pool from '../config/db.ts';
import { validateProfileUpdatePayload } from '../validators/validators.ts';
import type { ProfileUpdatePayload } from '../validators/validators.ts';
import type { Request, Response } from 'express';
import type { UserRow } from '../types/db.ts';

type UserIdParams = { id: string };
type Perfil = Pick<UserRow, CampoEditable | 'id' | 'username' | 'email'>;

export const getUserById = async (req: Request<UserIdParams>, res: Response) => {
    try {
        const { id} = req.params;

        const result = await pool.query<Perfil>(
            `SELECT name, last_name, email, username, username_public, telefono,
                    facebook_link, instagram_link, username_public_share,
                    banner_bg1, banner_bg2, banner_text1, banner_text2, id
             FROM goldenmessages.users WHERE id = $1`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(200).json({ user: null });
        }

        res.json({ user: result.rows });
    } catch (error) {
        console.error('Error al obtener el usuario:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};



// ✅ Campos que un usuario (o admin) puede editar en su perfil.
// NUNCA deben incluirse campos sensibles: id_role, password_hash, verificado,
// token_verificacion, id. Tampoco email: cambiarlo sin verificar la nueva dirección
// permitiría enviar los avisos de la app a cualquier correo ajeno.
const CAMPOS_EDITABLES = [
  "username_public",
  "name",
  "last_name",
  "telefono",
  "facebook_link",
  "instagram_link",
  "username_public_share",
  "banner_bg1",
  "banner_bg2",
  "banner_text1",
  "banner_text2"
] as const satisfies readonly (keyof UserRow)[];

type CampoEditable = (typeof CAMPOS_EDITABLES)[number];
const esCampoEditable = (clave: string): clave is CampoEditable =>
  (CAMPOS_EDITABLES as readonly string[]).includes(clave);

export const updateUserById = async (req: Request<UserIdParams, unknown, ProfileUpdatePayload | undefined>, res: Response) => {
  try {
    const { id } = req.params;
    const campos = req.body; // 👉 aquí recibimos solo los cambios

    if (!id) {
      return res.status(400).json({ error: "Falta el id de usuario" });
    }

    if (!campos || Object.keys(campos).length === 0) {
      return res.status(400).json({ error: "No hay cambios para actualizar" });
    }

    const validation = validateProfileUpdatePayload(campos);
    if (!validation.ok) {
      return res.status(400).json({ error: "Payload inválido", errors: validation.errors });
    }

    // 🛡️ Whitelist: solo se aplican los campos permitidos. Cualquier intento
    // de modificar campos sensibles (id_role, password_hash, verificado, token…)
    // se ignora por completo.
    const cambiosPermitidos: Partial<Record<CampoEditable, unknown>> = {};
    for (const key of Object.keys(campos)) {
      if (esCampoEditable(key)) {
        cambiosPermitidos[key] = campos[key];
      }
    }

    if (Object.keys(cambiosPermitidos).length === 0) {
      return res.status(400).json({ error: "No hay campos válidos para actualizar" });
    }

    // 🔧 Generamos la consulta con SQL parametrizado y SOLO las claves permitidas
    const keys = Object.keys(cambiosPermitidos);
    const values = Object.values(cambiosPermitidos);

    // Ej: ["name = $1", "email = $2", ...]
    const setQuery = keys.map((key, idx) => `${key} = $${idx + 1}`).join(", ");

    // Nunca RETURNING *: devolvería password_hash y token_verificacion.
    const query = `UPDATE goldenmessages.users SET ${setQuery} WHERE id = $${keys.length + 1} RETURNING id, name, last_name, email, username, username_public, telefono,
                             facebook_link, instagram_link, username_public_share,
                             banner_bg1, banner_bg2, banner_text1, banner_text2`;

    const result = await pool.query<Perfil>(query, [...values, id]);

    res.json({
      message: "Usuario actualizado correctamente",
      user: result.rows[0]
    });
  } catch (error) {
    console.error("❌ Error al actualizar el usuario:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};
