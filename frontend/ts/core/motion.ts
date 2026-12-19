// ts/core/motion.ts (se sirve como /js/core/motion.js) — identidad animada de las
// pantallas donde se crea un mensaje: fondo con destellos dorados, entrada escalonada
// de las ventanas (.gm-card), barra de pasos y celebración al sellar un mensaje.
// Todo es decorativo: con "reducir movimiento" activo no se anima nada.
(function () {
    const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sinMovimiento = (): boolean => reducirMovimiento.matches;

    document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.classList.add('gm-motion');
        crearAmbiente();
        escalonarVentanas();
        iniciarPasos();
    });

    /** Capa fija detrás del contenido: dos halos dorados que flotan y estrellas que titilan. */
    function crearAmbiente(): void {
        if (document.querySelector('.gm-ambient')) return;
        const capa = document.createElement('div');
        capa.className = 'gm-ambient';
        capa.setAttribute('aria-hidden', 'true');
        capa.append(crear('span', 'gm-ambient-orb gm-ambient-orb--a'), crear('span', 'gm-ambient-orb gm-ambient-orb--b'));
        for (let i = 0; i < 14; i++) {
            const estrella = crear('span', 'gm-ambient-star');
            estrella.style.setProperty('--x', `${(i * 37 + 11) % 100}%`);
            estrella.style.setProperty('--y', `${(i * 53 + 7) % 100}%`);
            estrella.style.setProperty('--d', `${(i % 7) * 0.6}s`);
            estrella.style.setProperty('--s', `${0.6 + (i % 4) * 0.25}`);
            capa.appendChild(estrella);
        }
        document.body.prepend(capa);
    }

    /** Cada ventana entra con un pequeño retraso respecto a la anterior. */
    function escalonarVentanas(): void {
        document.querySelectorAll<HTMLElement>('.gm-page .gm-card, .gm-page .gm-steps').forEach((ventana, i) => {
            ventana.style.setProperty('--gm-i', String(Math.min(i, 8)));
        });
    }

    /**
     * Barra de pasos: se construye a partir de las secciones con data-step dentro de
     * [data-steps-form]. Un paso queda completo cuando sus campos obligatorios son
     * válidos o, si no tiene obligatorios, cuando se ha rellenado alguno.
     */
    function iniciarPasos(): void {
        const formulario = document.querySelector<HTMLFormElement>('[data-steps-form]');
        const barra = document.querySelector<HTMLElement>('.gm-steps');
        if (!formulario || !barra) return;

        const secciones = Array.from(formulario.querySelectorAll<HTMLElement>('[data-step]'));
        if (secciones.length === 0) return;

        const lista = crear('ol', 'gm-steps-list');
        const progreso = crear('span', 'gm-steps-progress');
        progreso.setAttribute('aria-hidden', 'true');
        const relleno = crear('span', 'gm-steps-progress-fill');
        progreso.appendChild(relleno);

        const botones = secciones.map((seccion, i) => {
            if (!seccion.id) seccion.id = `paso-${i + 1}`;
            const icono = seccion.querySelector('.gm-icon-tile i')?.className ?? 'fa-solid fa-circle';
            const item = crear('li', 'gm-step');
            const boton = crear('button', 'gm-step-btn') as HTMLButtonElement;
            boton.type = 'button';
            boton.dataset.target = seccion.id;
            const marca = crear('span', 'gm-step-dot');
            marca.setAttribute('aria-hidden', 'true');
            const i1 = crear('i', icono);
            const i2 = crear('i', 'fa-solid fa-check gm-step-check');
            marca.append(i1, i2);
            const texto = crear('span', 'gm-step-label');
            texto.textContent = seccion.dataset.step ?? '';
            boton.append(marca, texto);
            boton.addEventListener('click', () => irASeccion(seccion));
            item.appendChild(boton);
            lista.appendChild(item);
            return boton;
        });

        barra.append(progreso, lista);
        // Hasta que el usuario se desplace, el paso activo es el primero.
        botones[0].classList.add('is-active');
        botones[0].setAttribute('aria-current', 'step');

        const actualizar = (): void => {
            let completos = 0;
            secciones.forEach((seccion, i) => {
                const completo = seccionCompleta(seccion);
                if (completo) completos++;
                const estabaCompleto = botones[i].classList.contains('is-done');
                botones[i].classList.toggle('is-done', completo);
                seccion.classList.toggle('is-done', completo);
                botones[i].setAttribute('aria-label', `${seccion.dataset.step}: ${completo ? 'completo' : 'pendiente'}`);
                if (completo && !estabaCompleto) destello(botones[i]);
            });
            relleno.style.transform = `scaleX(${completos / secciones.length})`;
            barra.classList.toggle('is-complete', completos === secciones.length);
        };

        formulario.addEventListener('input', actualizar);
        formulario.addEventListener('change', actualizar);
        // Los valores que carga la edición llegan sin evento: se revisa unas veces al inicio.
        actualizar();
        setTimeout(actualizar, 600);
        setTimeout(actualizar, 1800);

        // Paso activo = la sección que ocupa el centro de la pantalla.
        if ('IntersectionObserver' in window) {
            const observador = new IntersectionObserver((entradas) => {
                for (const entrada of entradas) {
                    if (!entrada.isIntersecting) continue;
                    const id = (entrada.target as HTMLElement).id;
                    botones.forEach((b) => {
                        const activo = b.dataset.target === id;
                        b.classList.toggle('is-active', activo);
                        if (activo) {
                            b.setAttribute('aria-current', 'step');
                            centrarEnBarra(lista, b);
                        } else {
                            b.removeAttribute('aria-current');
                        }
                    });
                }
            }, { rootMargin: '-45% 0px -50% 0px' });
            secciones.forEach((s) => observador.observe(s));
        }
    }

    function seccionCompleta(seccion: HTMLElement): boolean {
        const campos = Array.from(seccion.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select'))
            .filter((c) => !c.disabled && c.type !== 'hidden' && !c.closest('[hidden]'));
        const obligatorios = campos.filter((c) => c.required);
        if (obligatorios.length > 0) {
            return obligatorios.every((c) => c.value.trim() !== '' && c.checkValidity());
        }
        return campos.some((c) => (c instanceof HTMLInputElement && (c.type === 'radio' || c.type === 'checkbox')) ? c.checked : c.value.trim() !== '');
    }

    function irASeccion(seccion: HTMLElement): void {
        seccion.scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'start' });
        seccion.classList.remove('is-pinged');
        void seccion.offsetWidth;
        seccion.classList.add('is-pinged');
        const campo = seccion.querySelector<HTMLElement>('input:not([type=hidden]):not([type=radio]), textarea, select');
        campo?.focus({ preventScroll: true });
    }

    function centrarEnBarra(lista: HTMLElement, boton: HTMLElement): void {
        if (lista.scrollWidth <= lista.clientWidth) return;
        const destino = boton.offsetLeft - (lista.clientWidth - boton.offsetWidth) / 2;
        lista.scrollTo({ left: destino, behavior: sinMovimiento() ? 'auto' : 'smooth' });
    }

    /** Pequeño estallido de chispas alrededor de un elemento. */
    function destello(elemento: HTMLElement, cantidad = 8): void {
        if (sinMovimiento()) return;
        const caja = elemento.getBoundingClientRect();
        if (caja.width === 0) return;
        const capa = crear('span', 'gm-sparkle-burst');
        capa.setAttribute('aria-hidden', 'true');
        capa.style.left = `${caja.left + caja.width / 2}px`;
        capa.style.top = `${caja.top + caja.height / 2}px`;
        for (let i = 0; i < cantidad; i++) {
            const chispa = crear('span', 'gm-sparkle');
            const angulo = (360 / cantidad) * i + Math.random() * 20;
            chispa.style.setProperty('--a', `${angulo}deg`);
            chispa.style.setProperty('--r', `${26 + Math.random() * 18}px`);
            capa.appendChild(chispa);
        }
        document.body.appendChild(capa);
        setTimeout(() => capa.remove(), 900);
    }

    /**
     * Celebración al crear o guardar: el sobre se cierra con la estrella de la marca
     * y cae una lluvia corta de confeti dorado. No bloquea la pantalla.
     */
    function celebrar(titulo = '¡Mensaje sellado!', subtitulo = 'Ya está listo para compartir.'): void {
        if (sinMovimiento()) return;
        document.querySelector('.gm-celebration')?.remove();

        const capa = crear('div', 'gm-celebration');
        capa.setAttribute('aria-hidden', 'true');
        const sello = crear('div', 'gm-seal');
        sello.append(
            crear('span', 'gm-seal-ring'),
            crear('span', 'gm-seal-envelope'),
            crear('span', 'gm-seal-flap'),
            crear('span', 'gm-seal-star')
        );
        const textos = crear('div', 'gm-celebration-text');
        const t = crear('strong', '');
        t.textContent = titulo;
        const s = crear('span', '');
        s.textContent = subtitulo;
        textos.append(t, s);
        capa.append(sello, textos);

        const colores = ['var(--gm-gold)', '#e8d3a2', '#9c7a3c', '#f4efe6', '#ddbb78'];
        for (let i = 0; i < 36; i++) {
            const pieza = crear('span', i % 3 === 0 ? 'gm-confetti gm-confetti--star' : 'gm-confetti');
            pieza.style.setProperty('--x', `${Math.random() * 100}vw`);
            pieza.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
            pieza.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
            pieza.style.setProperty('--delay', `${Math.random() * 0.5}s`);
            pieza.style.setProperty('--dur', `${1.6 + Math.random() * 1.2}s`);
            pieza.style.setProperty('--c', colores[i % colores.length]);
            capa.appendChild(pieza);
        }

        document.body.appendChild(capa);
        setTimeout(() => capa.classList.add('is-leaving'), 2100);
        setTimeout(() => capa.remove(), 2700);
    }

    /** Muestra un panel con animación de entrada y lo acerca a la vista en pantallas pequeñas. */
    function revelar(panel: HTMLElement): void {
        panel.classList.remove('gm-reveal-in');
        void panel.offsetWidth;
        panel.classList.add('gm-reveal-in');
        if (window.matchMedia('(max-width: 1100px)').matches) {
            setTimeout(() => panel.scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'center' }), 250);
        }
    }

    /** Estado de carga de un botón mientras su petición está en curso. */
    function cargando(boton: HTMLButtonElement | null, activo: boolean, texto = 'Sellando tu mensaje…'): void {
        if (!boton) return;
        if (activo) {
            if (!boton.dataset.html) boton.dataset.html = boton.innerHTML;
            boton.disabled = true;
            boton.classList.add('is-loading');
            boton.replaceChildren(crear('span', 'gm-btn-envelope'), document.createTextNode(` ${texto}`));
            boton.firstElementChild!.setAttribute('aria-hidden', 'true');
        } else {
            boton.disabled = false;
            boton.classList.remove('is-loading');
            if (boton.dataset.html) boton.innerHTML = boton.dataset.html;
            delete boton.dataset.html;
        }
    }

    /** Animación corta al quitar un elemento antes de sacarlo del DOM. */
    function retirar(elemento: Element, alTerminar?: () => void): void {
        if (sinMovimiento()) {
            elemento.remove();
            alTerminar?.();
            return;
        }
        elemento.classList.add('gm-leaving');
        setTimeout(() => {
            elemento.remove();
            alTerminar?.();
        }, 260);
    }

    function crear(etiqueta: string, clase: string): HTMLElement {
        const el = document.createElement(etiqueta);
        if (clase) el.className = clase;
        return el;
    }

    window.gmMotion = { celebrar, destello, revelar, cargando, retirar };
})();
