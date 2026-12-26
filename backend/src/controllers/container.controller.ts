import type { Request, Response } from 'express';
import { esAdmin } from '../middlewares/authorization.ts';
import { ID_MAXIMO, validateContainerPayload } from '../validators/validators.ts';
import type { ContainerPayload } from '../validators/validators.ts';
import {
    ContainerError,
    createContainer,
    deleteContainer,
    getPublicContainer,
    listContainers,
    listOwnMessages,
    updateContainer
} from '../services/containerService.ts';

type IdParams = { id: string };

function responderError(res: Response, error: unknown, contexto: string) {
    if (error instanceof ContainerError) {
        return res.status(error.status).json({ success: false, error: error.message });
    }
    console.error(`Error al ${contexto}:`, error);
    return res.status(500).json({ success: false, error: 'Error interno del servidor' });
}

function idDeParam(req: Request<IdParams>): number | null {
    const id = Number(req.params.id);
    return Number.isInteger(id) && id > 0 && id <= ID_MAXIMO ? id : null;
}

// GET /api/containers → contenedores del usuario y sus mensajes disponibles.
export const getContainers = async (req: Request, res: Response) => {
    try {
        const userId = req.usuario!.id;
        const [containers, messages] = await Promise.all([listContainers(userId), listOwnMessages(userId)]);
        return res.json({ success: true, containers, messages });
    } catch (error) {
        return responderError(res, error, 'listar los contenedores');
    }
};

export const postContainer = async (req: Request<object, unknown, ContainerPayload>, res: Response) => {
    const validacion = validateContainerPayload(req.body);
    if (!validacion.ok || !validacion.value) {
        return res.status(400).json({ success: false, error: validacion.errors.join('. ') });
    }
    try {
        const container = await createContainer(req.usuario!.id, validacion.value);
        return res.status(201).json({ success: true, message: 'Contenedor creado correctamente', container });
    } catch (error) {
        return responderError(res, error, 'crear el contenedor');
    }
};

export const putContainer = async (req: Request<IdParams, unknown, ContainerPayload>, res: Response) => {
    const id = idDeParam(req);
    if (!id) {
        return res.status(400).json({ success: false, error: 'Id de contenedor no válido' });
    }
    const validacion = validateContainerPayload(req.body);
    if (!validacion.ok || !validacion.value) {
        return res.status(400).json({ success: false, error: validacion.errors.join('. ') });
    }
    try {
        const usuario = req.usuario!;
        const container = await updateContainer(id, usuario.id, esAdmin(usuario), validacion.value);
        return res.json({ success: true, message: 'Contenedor actualizado correctamente', container });
    } catch (error) {
        return responderError(res, error, 'actualizar el contenedor');
    }
};

export const removeContainer = async (req: Request<IdParams>, res: Response) => {
    const id = idDeParam(req);
    if (!id) {
        return res.status(400).json({ success: false, error: 'Id de contenedor no válido' });
    }
    try {
        const usuario = req.usuario!;
        await deleteContainer(id, usuario.id, esAdmin(usuario));
        return res.json({ success: true, message: 'Contenedor eliminado correctamente' });
    } catch (error) {
        return responderError(res, error, 'eliminar el contenedor');
    }
};

// GET /api/container/:hash → vista pública (sin sesión), no consume vistas.
export const getContainerPublic = async (req: Request<IdParams>, res: Response) => {
    const hash = req.params.id;
    if (!hash || hash.length > 100) {
        return res.status(404).json({ success: false, error: 'Contenedor no encontrado' });
    }
    try {
        const content = await getPublicContainer(hash);
        return res.json({ success: true, content });
    } catch (error) {
        if (error instanceof ContainerError && error.status === 403) {
            return res.status(403).json({ success: false, error: error.message, disponible: false });
        }
        return responderError(res, error, 'obtener el contenedor');
    }
};
