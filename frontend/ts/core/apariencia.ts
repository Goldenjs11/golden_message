// ts/core/apariencia.ts (se sirve como /js/core/apariencia.js): catálogo de animaciones
// y temas visuales de los mensajes, compartido por la vista pública y el panel.
//
// Las listas de ids deben coincidir con MESSAGE_ANIMATIONS y MESSAGE_THEMES de
// backend/src/types/db.ts (el backend rechaza cualquier otro valor). Un test lo comprueba.
// Los estilos de las animaciones, los temas y las partículas están en styles/core/apariencia.css.
(function () {
    const ANIMACION_POR_DEFECTO: IdAnimacion = "typewriter";
    const TEMA_POR_DEFECTO: IdTema = "classic";

    const ANIMACIONES: AnimacionMensaje[] = [
        { id: "typewriter", nombre: "Máquina de escribir", descripcion: "Letra por letra, como siempre." },
        { id: "fade", nombre: "Aparecer suave", descripcion: "El texto se funde desde transparente." },
        { id: "slide", nombre: "Deslizar", descripcion: "Sube desde abajo con suavidad." },
        { id: "words", nombre: "Palabra por palabra", descripcion: "Se revela una palabra a la vez." },
        { id: "bounce", nombre: "Rebote", descripcion: "Entra creciendo con un pequeño rebote." },
        { id: "glow", nombre: "Brillo", descripcion: "Aparece con un destello dorado." }
    ];

    const TEMAS: TemaMensaje[] = [
        {
            id: "classic", nombre: "Clásico", descripcion: "Negro cálido y oro, el estilo de siempre.",
            ambiente: "none",
            colores: { fondo1: "#ffffff", fondo2: "#ffffff", texto1: "#000000", texto2: "#000000", fuente: "Arial" }
        },
        {
            id: "romantic", nombre: "Romántico", descripcion: "Rosas profundos con corazones flotando.",
            ambiente: "hearts",
            colores: { fondo1: "#4a1028", fondo2: "#8c2147", texto1: "#ffe3ec", texto2: "#ffb3c8", fuente: "Georgia" }
        },
        {
            id: "birthday", nombre: "Cumpleaños", descripcion: "Colores vivos y lluvia de confeti.",
            ambiente: "confetti",
            colores: { fondo1: "#fff4d6", fondo2: "#ffd6e8", texto1: "#5b2a86", texto2: "#b92559", fuente: "Verdana" }
        },
        {
            id: "elegant", nombre: "Elegante", descripcion: "Marfil, tinta y destellos sutiles.",
            ambiente: "sparkles",
            colores: { fondo1: "#f7f1e5", fondo2: "#eadfc8", texto1: "#2b2418", texto2: "#7a5c2e", fuente: "Times New Roman" }
        },
        {
            id: "neon", nombre: "Neón", descripcion: "Noche azul con luces de neón y estrellas.",
            ambiente: "stars",
            colores: { fondo1: "#0b0f2e", fondo2: "#1d0b3a", texto1: "#5ef2ff", texto2: "#ff5ef7", fuente: "Tahoma" }
        },
        {
            id: "nature", nombre: "Naturaleza", descripcion: "Verdes suaves con pétalos que caen.",
            ambiente: "petals",
            colores: { fondo1: "#eef6e8", fondo2: "#d5ead0", texto1: "#24502f", texto2: "#407031", fuente: "Georgia" }
        },
        {
            id: "christmas", nombre: "Navidad", descripcion: "Verde pino, rojo y nieve cayendo.",
            ambiente: "snow",
            colores: { fondo1: "#0f3b2a", fondo2: "#1d5c3f", texto1: "#fff6e6", texto2: "#ffd36b", fuente: "Georgia" }
        },
        {
            id: "winter", nombre: "Invierno", descripcion: "Azules helados y copos de nieve.",
            ambiente: "snow",
            colores: { fondo1: "#eaf4fb", fondo2: "#cfe5f5", texto1: "#123a5a", texto2: "#306890", fuente: "Trebuchet MS" }
        },
        {
            id: "ocean", nombre: "Océano", descripcion: "Profundidad turquesa con burbujas que suben.",
            ambiente: "bubbles",
            colores: { fondo1: "#03445e", fondo2: "#05668d", texto1: "#e0fbfc", texto2: "#7de2d1", fuente: "Verdana" }
        },
        {
            id: "sunset", nombre: "Atardecer", descripcion: "Naranjas, rosas y violeta del cielo al caer el sol.",
            ambiente: "bokeh",
            colores: { fondo1: "#ff7e5f", fondo2: "#feb47b", texto1: "#3d0c3a", texto2: "#6b1d5c", fuente: "Georgia" }
        },
        {
            id: "aurora", nombre: "Aurora boreal", descripcion: "Cielo ártico con cortinas de luz verde y violeta.",
            ambiente: "stars",
            colores: { fondo1: "#0b1d2e", fondo2: "#132f45", texto1: "#b8ffde", texto2: "#c7a6ff", fuente: "Tahoma" }
        },
        {
            id: "galaxy", nombre: "Galaxia", descripcion: "Nebulosas moradas en el espacio profundo.",
            ambiente: "stars",
            colores: { fondo1: "#1a0b3b", fondo2: "#2e1065", texto1: "#f5e9ff", texto2: "#ff9de2", fuente: "Verdana" }
        },
        {
            id: "vaporwave", nombre: "Vaporwave", descripcion: "Rejilla retro de los 80 en rosa y cian.",
            ambiente: "none",
            colores: { fondo1: "#2b0a3d", fondo2: "#3e0f5c", texto1: "#ff71ce", texto2: "#01cdfe", fuente: "Arial" }
        },
        {
            id: "terminal", nombre: "Terminal", descripcion: "Pantalla de código verde con lluvia digital.",
            ambiente: "rain",
            colores: { fondo1: "#020a02", fondo2: "#041204", texto1: "#39ff14", texto2: "#a6ff8f", fuente: "Courier New" }
        },
        {
            id: "glass", nombre: "Cristal", descripcion: "Vidrio esmerilado sobre manchas de color.",
            ambiente: "bokeh",
            colores: { fondo1: "#f4f1ff", fondo2: "#e3f2ff", texto1: "#2d2a5a", texto2: "#6c4ab6", fuente: "Trebuchet MS" }
        },
        {
            id: "brutalist", nombre: "Brutalista", descripcion: "Amarillo intenso, bordes gruesos y sombra dura.",
            ambiente: "none",
            colores: { fondo1: "#ffffff", fondo2: "#ffffff", texto1: "#000000", texto2: "#000000", fuente: "Arial" }
        },
        {
            id: "minimal", nombre: "Minimalista", descripcion: "Blanco puro, mucho aire y una línea fina.",
            ambiente: "none",
            colores: { fondo1: "#ffffff", fondo2: "#fafafa", texto1: "#111111", texto2: "#555555", fuente: "Arial" }
        },
        {
            id: "vintage", nombre: "Vintage", descripcion: "Papel sepia y marco de postal antigua.",
            ambiente: "none",
            colores: { fondo1: "#f3e7c9", fondo2: "#e8d5a8", texto1: "#4a3520", texto2: "#8b5a2b", fuente: "Times New Roman" }
        },
        {
            id: "autumn", nombre: "Otoño", descripcion: "Ocres y cobres con hojas que caen.",
            ambiente: "leaves",
            colores: { fondo1: "#fff1e0", fondo2: "#ffd9b0", texto1: "#5a2a0c", texto2: "#9e4918", fuente: "Georgia" }
        },
        {
            id: "sakura", nombre: "Sakura", descripcion: "Rosa pastel japonés con flores de cerezo.",
            ambiente: "petals",
            colores: { fondo1: "#fff0f5", fondo2: "#ffd6e5", texto1: "#7a2048", texto2: "#aa3868", fuente: "Palatino Linotype" }
        },
        {
            id: "tropical", nombre: "Tropical", descripcion: "Turquesa, lima y coral de playa caribeña.",
            ambiente: "bokeh",
            colores: { fondo1: "#00b4a6", fondo2: "#26d0a8", texto1: "#04302d", texto2: "#4f1505", fuente: "Verdana" }
        },
        {
            id: "halloween", nombre: "Halloween", descripcion: "Noche negra, naranja calabaza y chispas.",
            ambiente: "embers",
            colores: { fondo1: "#1a0f1f", fondo2: "#2d1436", texto1: "#ff8c1a", texto2: "#ffd166", fuente: "Impact" }
        },
        {
            id: "disco", nombre: "Disco", descripcion: "Púrpura y oro con luces de bola de espejos.",
            ambiente: "bokeh",
            colores: { fondo1: "#2a0845", fondo2: "#6441a5", texto1: "#ffe57f", texto2: "#ffffff", fuente: "Trebuchet MS" }
        },
        {
            id: "graduation", nombre: "Graduación", descripcion: "Azul marino y dorado para celebrar logros.",
            ambiente: "confetti",
            colores: { fondo1: "#0b1f4b", fondo2: "#16337a", texto1: "#ffd56b", texto2: "#fff3cc", fuente: "Times New Roman" }
        },
        {
            id: "wedding", nombre: "Boda", descripcion: "Blanco champán, perlas y pétalos blancos.",
            ambiente: "petals",
            colores: { fondo1: "#fffdf8", fondo2: "#f6efe3", texto1: "#5b4a3a", texto2: "#82673d", fuente: "Palatino Linotype" }
        },
        {
            id: "baby", nombre: "Bebé", descripcion: "Celeste y rosa pastel con burbujas suaves.",
            ambiente: "bubbles",
            colores: { fondo1: "#e3f2ff", fondo2: "#ffe4f0", texto1: "#3d5a80", texto2: "#b73776", fuente: "Comic Sans MS" }
        },
        {
            id: "friendship", nombre: "Amistad", descripcion: "Amarillo sol y globos de colores.",
            ambiente: "balloons",
            colores: { fondo1: "#fff8d6", fondo2: "#ffe9a8", texto1: "#5a3e00", texto2: "#9e5600", fuente: "Verdana" }
        },
        {
            id: "music", nombre: "Musical", descripcion: "Escenario oscuro con notas que flotan.",
            ambiente: "notes",
            colores: { fondo1: "#16112b", fondo2: "#2a1f52", texto1: "#f0e6ff", texto2: "#7cf2ff", fuente: "Tahoma" }
        },
        {
            id: "passion", nombre: "Pasión", descripcion: "Rojo fuego con brasas que suben.",
            ambiente: "embers",
            colores: { fondo1: "#3b0000", fondo2: "#7a0a0a", texto1: "#ffe1c4", texto2: "#ffb347", fuente: "Georgia" }
        },
        {
            id: "coffee", nombre: "Café", descripcion: "Tonos latte y chocolate, cálido y acogedor.",
            ambiente: "none",
            colores: { fondo1: "#f5e6d3", fondo2: "#e6cfb3", texto1: "#3e2723", texto2: "#795548", fuente: "Georgia" }
        },
        {
            id: "gratitude", nombre: "Gratitud", descripcion: "Dorado tierra con luciérnagas que brillan.",
            ambiente: "fireflies",
            colores: { fondo1: "#2d2a12", fondo2: "#4a4419", texto1: "#fff4c2", texto2: "#ffd95a", fuente: "Palatino Linotype" }
        },
        {
            id: "mystic", nombre: "Místico", descripcion: "Índigo profundo, magia y luces flotantes.",
            ambiente: "fireflies",
            colores: { fondo1: "#1b1446", fondo2: "#2e1f6b", texto1: "#e8ddff", texto2: "#9ee7ff", fuente: "Palatino Linotype" }
        },
        {
            id: "candy", nombre: "Dulce", descripcion: "Rayas de caramelo y globos pastel.",
            ambiente: "balloons",
            colores: { fondo1: "#fff0fa", fondo2: "#e9f7ff", texto1: "#b5179e", texto2: "#4361ee", fuente: "Comic Sans MS" }
        },
        {
            id: "rainy", nombre: "Lluvia", descripcion: "Gris azulado y gotas, ideal para extrañar.",
            ambiente: "rain",
            colores: { fondo1: "#dfe6ee", fondo2: "#c3cfdc", texto1: "#22313f", texto2: "#405870", fuente: "Trebuchet MS" }
        },
        {
            id: "comic", nombre: "Cómic", descripcion: "Viñeta de cómic con puntos y contorno negro.",
            ambiente: "none",
            colores: { fondo1: "#ffffff", fondo2: "#fff9c4", texto1: "#d50000", texto2: "#1a237e", fuente: "Impact" }
        },
        {
            id: "luxury", nombre: "Lujo", descripcion: "Negro mate y oro con destellos.",
            ambiente: "sparkles",
            colores: { fondo1: "#0d0d0d", fondo2: "#1f1a12", texto1: "#f5d98b", texto2: "#b8860b", fuente: "Times New Roman" }
        },
        {
            id: "pride", nombre: "Arcoíris", descripcion: "Todos los colores del arcoíris con confeti.",
            ambiente: "confetti",
            colores: { fondo1: "#ffffff", fondo2: "#f4f0ff", texto1: "#e40303", texto2: "#004dff", fuente: "Arial" }
        },
        {
            id: "mint", nombre: "Menta fresca", descripcion: "Verde menta y aqua, limpio y ligero.",
            ambiente: "bubbles",
            colores: { fondo1: "#e8fff6", fondo2: "#c9f5e4", texto1: "#0b4f3c", texto2: "#0e7759", fuente: "Tahoma" }
        },
        {
            id: "lavender", nombre: "Lavanda", descripcion: "Campos de lavanda, lila suave y relajante.",
            ambiente: "petals",
            colores: { fondo1: "#f3ecff", fondo2: "#e2d4fb", texto1: "#3f2a6b", texto2: "#6c48b7", fuente: "Georgia" }
        }
    ];

    // Velocidades de cada efecto (ms).
    const VELOCIDAD_LETRA = 35;
    const VELOCIDAD_PALABRA = 160;
    const DURACION_EFECTO_CSS = 900;

    function esAnimacion(valor: unknown): valor is IdAnimacion {
        return typeof valor === "string" && ANIMACIONES.some((a) => a.id === valor);
    }

    function esTema(valor: unknown): valor is IdTema {
        return typeof valor === "string" && TEMAS.some((t) => t.id === valor);
    }

    function normalizarAnimacion(valor: unknown): IdAnimacion {
        return esAnimacion(valor) ? valor : ANIMACION_POR_DEFECTO;
    }

    function normalizarTema(valor: unknown): IdTema {
        return esTema(valor) ? valor : TEMA_POR_DEFECTO;
    }

    function obtenerTema(valor: unknown): TemaMensaje {
        const id = normalizarTema(valor);
        return TEMAS.find((t) => t.id === id)!;
    }

    function prefiereMenosMovimiento(): boolean {
        return typeof window.matchMedia === "function"
            && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    // Emojis (con banderas, tonos de piel y secuencias unidas) y teclas como 1️⃣.
    const EMOJI = /((?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F\u20E3|\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)(?:\p{Emoji_Modifier}|\uFE0F|\u200D\p{Extended_Pictographic}\uFE0F?)*)/u;

    /**
     * Escribe `texto` en `elemento`. Los emojis van en su propio <span>: con el texto
     * en degradado (relleno transparente) solo se vería su silueta.
     */
    function ponerTexto(elemento: HTMLElement, texto: string): void {
        const trozos = texto.split(EMOJI);
        if (trozos.length === 1) {
            elemento.textContent = texto;
            return;
        }
        // split con un grupo alterna texto (posiciones pares) y emoji (impares).
        elemento.replaceChildren(...trozos.map((trozo, i) => {
            if (i % 2 === 0) return document.createTextNode(trozo);
            const emoji = document.createElement("span");
            emoji.className = "gm-emoji";
            emoji.textContent = trozo;
            return emoji;
        }));
    }

    /** Letras tal como se ven: un emoji compuesto o una letra con tilde cuentan como una. */
    function letrasDe(texto: string): string[] {
        return typeof Intl.Segmenter === "function"
            ? Array.from(new Intl.Segmenter("es", { granularity: "grapheme" }).segment(texto), (s) => s.segment)
            : Array.from(texto);
    }

    /**
     * Muestra `texto` dentro de `elemento` con la animación indicada y llama a
     * `alTerminar` cuando el texto queda completo. Devuelve una función que
     * cancela la animación (útil en vistas previas que se repiten).
     */
    function animarTexto(elemento: HTMLElement, texto: string, animacion: unknown, alTerminar?: () => void): () => void {
        const efecto = normalizarAnimacion(animacion);
        const temporizadores: ReturnType<typeof setTimeout>[] = [];
        const programar = (fn: () => void, ms: number) => { temporizadores.push(setTimeout(fn, ms)); };
        const cancelar = () => temporizadores.forEach(clearTimeout);

        ANIMACIONES.forEach((a) => elemento.classList.remove(`gm-anim-${a.id}`));
        elemento.textContent = "";

        if (prefiereMenosMovimiento()) {
            ponerTexto(elemento, texto);
            // El texto sale de golpe, pero termina cuando lo haría animado: así queda
            // en pantalla el mismo tiempo de lectura.
            const duracion = efecto === "typewriter" ? letrasDe(texto).length * VELOCIDAD_LETRA
                : efecto === "words" ? texto.trim().split(/\s+/).length * VELOCIDAD_PALABRA
                : DURACION_EFECTO_CSS;
            programar(() => alTerminar?.(), duracion);
            return cancelar;
        }

        if (efecto === "typewriter") {
            const letras = letrasDe(texto);
            let i = 0;
            const escribir = () => {
                if (i < letras.length) {
                    i++;
                    ponerTexto(elemento, letras.slice(0, i).join(""));
                    programar(escribir, VELOCIDAD_LETRA);
                } else {
                    alTerminar?.();
                }
            };
            escribir();
            return cancelar;
        }

        if (efecto === "words") {
            // Se añade el texto palabra a palabra (sin <span> por palabra) para que
            // los degradados de texto sigan aplicándose al bloque completo.
            const partes = texto.split(/(\s+)/).filter((p) => p.length > 0);
            let i = 0;
            const siguiente = () => {
                if (i < partes.length) {
                    ponerTexto(elemento, partes.slice(0, i + 1).join(""));
                    const eraEspacio = /^\s+$/.test(partes[i]);
                    i++;
                    programar(siguiente, eraEspacio ? 0 : VELOCIDAD_PALABRA);
                } else {
                    alTerminar?.();
                }
            };
            siguiente();
            return cancelar;
        }

        // fade, slide, bounce y glow son animaciones CSS sobre el bloque.
        ponerTexto(elemento, texto);
        // Forzamos un reflow para que la animación se reinicie si se repite.
        void elemento.offsetWidth;
        elemento.classList.add(`gm-anim-${efecto}`);
        programar(() => alTerminar?.(), DURACION_EFECTO_CSS);
        return cancelar;
    }

    // ─── Temas ──────────────────────────────────────────────────────────────

    /** Marca `raiz` con el tema; los estilos de styles/core/apariencia.css hacen el resto. */
    function aplicarTema(raiz: HTMLElement, tema: unknown): void {
        raiz.setAttribute("data-gm-msg-theme", normalizarTema(tema));
    }

    const PARTICULAS: Record<Exclude<AmbienteTema, "none">, { cantidad: number; simbolos: string[] }> = {
        hearts: { cantidad: 16, simbolos: ["❤", "❥", "♥"] },
        confetti: { cantidad: 36, simbolos: [""] },
        sparkles: { cantidad: 18, simbolos: ["✦", "✧", "·"] },
        stars: { cantidad: 28, simbolos: ["✦", "·", "⋆"] },
        petals: { cantidad: 16, simbolos: [""] },
        snow: { cantidad: 34, simbolos: ["❄", "❅", "•", "❆"] },
        bubbles: { cantidad: 18, simbolos: [""] },
        bokeh: { cantidad: 12, simbolos: [""] },
        rain: { cantidad: 60, simbolos: [""] },
        embers: { cantidad: 26, simbolos: [""] },
        leaves: { cantidad: 18, simbolos: [""] },
        notes: { cantidad: 16, simbolos: ["♪", "♫", "♬", "♩"] },
        balloons: { cantidad: 12, simbolos: [""] },
        fireflies: { cantidad: 24, simbolos: [""] }
    };

    const COLORES_CONFETI = ["#ff6b6b", "#ffd93d", "#6bcb77", "#4d96ff", "#c77dff", "#ff9f1c"];
    const COLORES_HOJAS = ["#c4621f", "#e9a23b", "#a63d12", "#d98b2b", "#8c5a1c"];
    const COLORES_GLOBOS = ["#ff5d8f", "#ffd23f", "#3bceac", "#5e60ce", "#ff9f1c", "#4cc9f0"];
    // Ambientes cuyas partículas se reparten por toda la altura en lugar de caer o subir.
    const AMBIENTES_FIJOS: AmbienteTema[] = ["sparkles", "stars", "bokeh", "fireflies"];

    const azar = (min: number, max: number) => min + Math.random() * (max - min);

    /**
     * Crea dentro de `contenedor` una capa decorativa con las partículas del tema
     * (corazones, confeti...). Devuelve una función que la elimina. No hace nada
     * si el tema no tiene ambiente o si el usuario pidió reducir el movimiento.
     */
    function iniciarAmbiente(contenedor: HTMLElement, tema: unknown): () => void {
        contenedor.querySelectorAll(":scope > .gm-ambient").forEach((capa) => capa.remove());

        const { ambiente } = obtenerTema(tema);
        if (ambiente === "none" || prefiereMenosMovimiento()) return () => {};

        const config = PARTICULAS[ambiente];
        const capa = document.createElement("div");
        capa.className = `gm-ambient gm-ambient-${ambiente}`;
        capa.setAttribute("aria-hidden", "true");

        for (let i = 0; i < config.cantidad; i++) {
            const particula = document.createElement("span");
            particula.className = "gm-particle";
            particula.textContent = config.simbolos[i % config.simbolos.length];
            particula.style.left = `${azar(0, 100)}%`;
            particula.style.animationDelay = `${azar(-12, 0)}s`;
            particula.style.animationDuration = `${azar(7, 14)}s`;
            particula.style.setProperty("--gm-p-size", `${azar(0.6, 1.4)}`);
            particula.style.setProperty("--gm-p-drift", `${azar(-40, 40)}px`);
            if (ambiente === "confetti") {
                particula.style.background = COLORES_CONFETI[i % COLORES_CONFETI.length];
            }
            if (ambiente === "leaves") {
                particula.style.background = COLORES_HOJAS[i % COLORES_HOJAS.length];
            }
            if (ambiente === "balloons") {
                particula.style.background = COLORES_GLOBOS[i % COLORES_GLOBOS.length];
            }
            if (ambiente === "rain") {
                // La lluvia cae mucho más rápido que el resto de partículas.
                particula.style.animationDelay = `${azar(-2, 0)}s`;
                particula.style.animationDuration = `${azar(0.9, 1.6)}s`;
                particula.style.setProperty("--gm-p-drift", "-12px");
            }
            if (AMBIENTES_FIJOS.includes(ambiente)) {
                particula.style.top = `${azar(0, 100)}%`;
            }
            capa.appendChild(particula);
        }

        contenedor.prepend(capa);
        return () => capa.remove();
    }

    // ─── Tarjeta de quien envía (.gm-access-card de views_mensajes y views_contenedor) ───

    const DEFAULT_BANNER_BG1 = "#9c7a3c";
    const DEFAULT_BANNER_BG2 = "#e8d3a2";
    const DEFAULT_BANNER_TEXT1 = "#ffffff";
    const DEFAULT_BANNER_TEXT2 = "#ffffff";

    function normalizarUrl(url: string): string {
        if (!url) return "";
        if (!/^https?:\/\//i.test(url)) {
            return "https://" + url;
        }
        return url;
    }

    // El icono de una red social solo se ve si el creador la configuró.
    function mostrarRedSocial(id: string, url: string | null | undefined): void {
        const enlace = document.getElementById(id) as HTMLAnchorElement | null;
        if (!enlace) return;
        enlace.classList.toggle("d-none", !url);
        if (url) enlace.href = normalizarUrl(url);
        else enlace.removeAttribute("href");
    }

    /** Pinta la tarjeta con los datos del creador y los colores del tema. */
    function pintarTarjeta(tema: unknown, datosBaner: BannerUsuario | undefined): void {
        const bannerCard = document.getElementById('bannerPreview');
        const usernameDisplay = document.getElementById('usernameDisplay');
        const avatarInitial = document.getElementById('avatarInitial');
        const statusBadge = document.getElementById('messageStatusBadge');

        if (!usernameDisplay) return;

        const nombre = datosBaner?.username_public || "Anónimo";
        mostrarRedSocial('facebookLinkPreview', datosBaner?.facebook_link);
        mostrarRedSocial('instagramLinkPreview', datosBaner?.instagram_link);

        // La tarjeta usa los colores del tema. Con el tema clásico, los que
        // el usuario eligió en su perfil o, si no eligió, el dorado de siempre.
        const conTema = normalizarTema(tema) !== TEMA_POR_DEFECTO;
        const { colores } = obtenerTema(tema);
        const bg1 = conTema ? colores.fondo1 : datosBaner?.banner_bg1 || DEFAULT_BANNER_BG1;
        const bg2 = conTema ? colores.fondo2 : datosBaner?.banner_bg2 || DEFAULT_BANNER_BG2;
        const text1 = conTema ? colores.texto1 : datosBaner?.banner_text1 || DEFAULT_BANNER_TEXT1;
        const text2 = conTema ? colores.texto2 : datosBaner?.banner_text2 || DEFAULT_BANNER_TEXT2;

        if (bannerCard) {
            bannerCard.style.background = `linear-gradient(135deg, ${bg1}, ${bg2})`;
            bannerCard.style.color = conTema ? text1 : "";
            bannerCard.classList.toggle("gm-access-themed", conTema);
            bannerCard.classList.remove("is-pending");
        }

        // 🎨 Aplicamos el degradado del nombre (texto)
        ponerTexto(usernameDisplay, nombre);
        usernameDisplay.style.background = `linear-gradient(45deg, ${text1}, ${text2})`;
        usernameDisplay.style.setProperty("-webkit-background-clip", "text");
        usernameDisplay.style.setProperty("-webkit-text-fill-color", "transparent");
        usernameDisplay.style.backgroundClip = "text";

        if (avatarInitial) {
            avatarInitial.textContent = letrasDe(nombre)[0].toUpperCase();
        }

        if (statusBadge) {
            statusBadge.textContent = datosBaner ? "Mensaje para ti" : "Mensaje anónimo";
            statusBadge.classList.toggle("is-active", !!datosBaner);
        }
    }

    // ─── Selector de temas del panel (styles/core/selector-temas.css) ───────

    /**
     * Llena `contenedor` con una opción por tema (radios con el nombre `grupo`).
     * `alCambiar` recibe el tema elegido por el usuario y su muestra.
     */
    function crearSelectorTemas(
        contenedor: HTMLElement,
        grupo: string,
        alCambiar: (tema: IdTema, muestra: HTMLElement) => void
    ): SelectorTemas {
        const radios = TEMAS.map((tema) => {
            const opcion = document.createElement("label");
            opcion.className = "gm-theme-option";

            const muestra = document.createElement("span");
            muestra.className = "gm-theme-swatch gm-theme-preview";
            aplicarTema(muestra, tema.id);
            muestra.setAttribute("aria-hidden", "true");
            const letra = document.createElement("span");
            letra.textContent = "Aa";
            letra.style.fontFamily = tema.colores.fuente;
            letra.style.background = `linear-gradient(135deg, ${tema.colores.texto1}, ${tema.colores.texto2})`;
            letra.style.setProperty("-webkit-background-clip", "text");
            letra.style.setProperty("-webkit-text-fill-color", "transparent");
            muestra.appendChild(letra);

            const radio = document.createElement("input");
            radio.type = "radio";
            radio.name = grupo;
            radio.value = tema.id;
            radio.checked = tema.id === TEMA_POR_DEFECTO;
            radio.addEventListener("change", () => alCambiar(tema.id, muestra));

            const nombre = document.createElement("strong");
            nombre.textContent = tema.nombre;
            const descripcion = document.createElement("small");
            descripcion.textContent = tema.descripcion;

            opcion.append(radio, muestra, nombre, descripcion);
            return { radio, opcion };
        });
        contenedor.replaceChildren(...radios.map(({ opcion }) => opcion));

        return {
            valor: () => normalizarTema(radios.find(({ radio }) => radio.checked)?.radio.value),
            seleccionar: (tema) => {
                const id = normalizarTema(tema);
                radios.forEach(({ radio }) => { radio.checked = radio.value === id; });
            }
        };
    }

    window.gmApariencia = {
        ANIMACIONES,
        TEMAS,
        ANIMACION_POR_DEFECTO,
        TEMA_POR_DEFECTO,
        normalizarAnimacion,
        normalizarTema,
        obtenerTema,
        ponerTexto,
        letrasDe,
        animarTexto,
        aplicarTema,
        iniciarAmbiente,
        pintarTarjeta,
        crearSelectorTemas
    };
})();
