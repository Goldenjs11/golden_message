import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import messageRoutes from "./routes/message.routes.ts";
import { verificarCuenta, logout } from "./controllers/authentication.controller.ts";
import { paginaMensaje, paginaContenedor } from "./controllers/paginas.controller.ts";
import { methods as authorization } from "./middlewares/authorization.ts";
import { notFoundHandler, errorHandler } from "./middlewares/errorHandler.ts";
import pool from "./config/db.ts";
import logger from "./utils/logger.ts";
import { uploadRoot, publicUploadBase } from './config/uploads.ts';
import { crearOpcionesCors } from './config/cors.ts';
import { securityHeaders } from './middlewares/security.ts';
import { servirScriptsFrontend } from './config/frontendScripts.ts';

export const app = express();
const PORT = process.env.PORT || 4000;

// Proxies de confianza delante de la app: de ellos depende la IP de cada visitante
// (límites de peticiones y reacciones). Con un número mayor al real se podría falsear.
app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);
app.disable("x-powered-by");

// En producción, un JWT_SECRET ausente o corto permite falsificar sesiones.
if (process.env.NODE_ENV === "production" && (process.env.JWT_SECRET || "").length < 32) {
  logger.fatal("JWT_SECRET debe tener al menos 32 caracteres en producción");
  process.exit(1);
}

// Necesario para __dirname en ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(securityHeaders);
app.use(cors(crearOpcionesCors()));

// Hacemos que la carpeta uploads sea pública desde la configuración central
app.use(publicUploadBase, express.static(uploadRoot));

// Middlewares
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

app.get('/health', async (req, res) => {
  const health = {
    status: 'ok',
    service: 'golden-message',
    database: 'unknown',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  };

  try {
    await pool.query('SELECT 1');
    health.database = 'ok';
    return res.json(health);
  } catch (error) {
    health.status = 'degraded';
    health.database = 'down';
    // No exponemos error.message: puede revelar host, usuario o puerto de la BD.
    logger.error({ err: error }, 'Health check: base de datos no disponible');
    return res.status(503).json(health);
  }
});

// Rutas de la API
app.use("/api", messageRoutes);

// Servir frontend: los scripts /js/*.js salen de frontend/ts/*.ts sin tipos.
app.use("/js", servirScriptsFrontend(path.join(__dirname, "../../frontend/ts")));
for (const carpeta of ["assets", "pages", "styles"]) {
  app.use(`/${carpeta}`, express.static(path.join(__dirname, "../../frontend", carpeta)));
}

// Navegadores y lectores de enlaces piden el favicon en la raíz.
app.get("/favicon.ico", (req, res) => {
  res.sendFile(path.join(__dirname, "../../frontend/assets/brand", "favicon.ico"));
});

// Ruta raíz → carga el login.html
app.get("/", (req, res) => {    
  res.sendFile(path.join(__dirname, "../../frontend/pages", "about.html"));
});
app.get("/login", (req, res) => {    
  res.sendFile(path.join(__dirname, "../../frontend/pages", "login.html"));
});


app.get("/register", (req, res) => {    
  res.sendFile(path.join(__dirname, "../../frontend/pages", "register.html"));
});
app.get("/verificar/:token", (req, res) => {
  verificarCuenta(req, res);
});
app.get("/logout", logout);

app.get("/admin",authorization.soloSesion, (req, res) => {    
  res.sendFile(path.join(__dirname, "../../frontend/pages/admin", "menu.html"));
});


app.get("/admin/gestionmensajes",authorization.soloSesion, authorization.verificarPermiso("Gestión de Mensajes"), (req, res) => {    
  res.sendFile(path.join(__dirname, "../../frontend/pages/admin", "gestion mensajes.html"));
});
app.get("/admin/creacionmensajes",authorization.soloSesion, authorization.verificarPermiso("Crear Mensaje"), (req, res) => {    
  res.sendFile(path.join(__dirname, "../../frontend/pages/admin", "creacion mensajes.html"));
});
app.get("/admin/perfil",authorization.soloSesion, authorization.verificarPermiso("Gestión de Perfil"), (req, res) => {    
  res.sendFile(path.join(__dirname, "../../frontend/pages/admin", "gestion de perfil.html"));
});
app.get("/admin/contenedores",authorization.soloSesion, authorization.verificarPermiso("Contenedores"), (req, res) => {
  res.sendFile(path.join(__dirname, "../../frontend/pages/admin", "contenedores.html"));
});
app.get("/admin/detallemensajes",authorization.soloSesion, (req, res) => {    
  res.sendFile(path.join(__dirname, "../../frontend/pages/admin", "detalle mensajes.html"));
});
app.get("/views_message", paginaMensaje);
app.get("/contenedor", paginaContenedor);

app.use(notFoundHandler);
app.use(errorHandler);

export function iniciarServidor(): void {
  const servidor = app.listen(PORT, (error) => {
    if (error) {
      logger.fatal({ err: error }, `No se pudo escuchar en el puerto ${PORT}`);
      process.exit(1);
    }
    logger.info(`Servidor corriendo en http://localhost:${PORT}`);
  });

  // Al desplegar, el alojamiento envía SIGTERM: se terminan las peticiones en curso
  // (alguien puede estar guardando) antes de cerrar, con un tope de 10 segundos.
  process.once('SIGTERM', () => {
    setTimeout(() => process.exit(0), 10_000).unref();
    servidor.close(() => { void pool.end().finally(() => process.exit(0)); });
    servidor.closeIdleConnections();
  });
}

// Solo escucha si se ejecuta directamente (`node backend/src/server.ts`), no al
// importarlo desde los tests.
if (import.meta.main) {
  iniciarServidor();
}
