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
            colores: { fondo1: "#fff4d6", fondo2: "#ffd6e8", texto1: "#5b2a86", texto2: "#d6336c", fuente: "Verdana" }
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
            colores: { fondo1: "#eef6e8", fondo2: "#d5ead0", texto1: "#24502f", texto2: "#4f8a3c", fuente: "Georgia" }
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
            elemento.textContent = texto;
            programar(() => alTerminar?.(), 0);
            return cancelar;
        }

        if (efecto === "typewriter") {
            let i = 0;
            const escribir = () => {
                if (i < texto.length) {
                    elemento.textContent += texto.charAt(i);
                    i++;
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
                    elemento.textContent += partes[i];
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
        elemento.textContent = texto;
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
        petals: { cantidad: 16, simbolos: [""] }
    };

    const COLORES_CONFETI = ["#ff6b6b", "#ffd93d", "#6bcb77", "#4d96ff", "#c77dff", "#ff9f1c"];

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
            if (ambiente === "sparkles" || ambiente === "stars") {
                particula.style.top = `${azar(0, 100)}%`;
            }
            capa.appendChild(particula);
        }

        contenedor.prepend(capa);
        return () => capa.remove();
    }

    window.gmApariencia = {
        ANIMACIONES,
        TEMAS,
        ANIMACION_POR_DEFECTO,
        TEMA_POR_DEFECTO,
        normalizarAnimacion,
        normalizarTema,
        obtenerTema,
        animarTexto,
        aplicarTema,
        iniciarAmbiente
    };
})();
