// ts/contenedor.ts (se sirve como /js/contenedor.js): vista pública de un contenedor.
// Lista los mensajes del contenedor; cada uno se abre en su propia vista
// (/views_message), que aplica sus reglas de vistas, fechas y contraseña.

interface MensajeContenedor {
    title: string;
    theme: string | null;
    hash_link_id: string;
}

interface RespuestaContenedor {
    success: boolean;
    error?: string;
    content?: {
        title: string;
        description: string | null;
        theme: string | null;
        messages: MensajeContenedor[];
        banerUser?: BannerUsuario;
    };
}

(function () {
    const titulo = document.getElementById('containerTitle')!;
    const de = document.getElementById('containerFrom')!;
    const descripcion = document.getElementById('containerDescription')!;
    const aviso = document.getElementById('containerNotice')!;
    const lista = document.getElementById('containerMessages')!;
    const pista = document.getElementById('containerHint')!;

    function mostrarAviso(texto: string): void {
        titulo.textContent = 'No disponible';
        aviso.querySelector('span')!.textContent = texto;
        aviso.classList.remove('d-none');
    }

    function crearItem(mensaje: MensajeContenedor, indice: number, hashContenedor: string): HTMLLIElement {
        const li = document.createElement('li');
        const enlace = document.createElement('a');
        enlace.className = 'ct-item';
        const url = new URL('/views_message', window.location.origin);
        url.searchParams.set('id_messagge', mensaje.hash_link_id);
        url.searchParams.set('contenedor', hashContenedor);
        enlace.href = url.pathname + url.search;

        const numero = document.createElement('span');
        numero.className = 'ct-item-number';
        numero.textContent = String(indice + 1);
        const tema = window.gmApariencia?.obtenerTema(mensaje.theme);
        if (tema) {
            numero.style.background = `linear-gradient(135deg, ${tema.colores.fondo1}, ${tema.colores.fondo2})`;
            numero.style.color = tema.colores.texto1;
        }

        const texto = document.createElement('span');
        texto.className = 'ct-item-title';
        texto.textContent = mensaje.title || 'Mensaje sin título';

        const flecha = document.createElement('i');
        flecha.className = 'fa-solid fa-chevron-right';
        flecha.setAttribute('aria-hidden', 'true');

        enlace.append(numero, texto, flecha);
        li.append(enlace);
        return li;
    }

    async function cargar(): Promise<void> {
        const hash = new URLSearchParams(window.location.search).get('id');
        if (!hash) {
            mostrarAviso('Falta el identificador del contenedor en el enlace.');
            return;
        }

        try {
            const respuesta = await fetch(`/api/container/${encodeURIComponent(hash)}`);
            const datos = await respuesta.json() as RespuestaContenedor;
            if (!datos.success || !datos.content) {
                mostrarAviso(datos.error || 'Este contenedor no está disponible.');
                return;
            }

            const { title, description, theme, messages, banerUser } = datos.content;
            // Mismo mecanismo que la vista de un mensaje: colores de la página y partículas.
            window.gmApariencia?.aplicarTema(document.body, theme);
            window.gmApariencia?.iniciarAmbiente(document.body, theme);
            titulo.textContent = title;
            document.title = `${title} · Golden Message`;

            if (description) {
                descripcion.textContent = description;
                descripcion.classList.remove('d-none');
            }
            if (banerUser?.username_public) {
                de.textContent = `De parte de ${banerUser.username_public}`;
                de.classList.remove('d-none');
            }

            if (messages.length === 0) {
                aviso.querySelector('span')!.textContent = 'Este contenedor aún no tiene mensajes disponibles.';
                aviso.classList.remove('d-none');
                return;
            }

            messages.forEach((mensaje, indice) => lista.append(crearItem(mensaje, indice, hash)));
            pista.classList.remove('d-none');
        } catch (error) {
            console.error('Error al cargar el contenedor:', error);
            mostrarAviso('No se pudo cargar el contenedor. Inténtalo de nuevo.');
        }
    }

    document.addEventListener('DOMContentLoaded', () => { void cargar(); });
})();
