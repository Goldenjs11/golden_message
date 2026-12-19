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

    /**
     * Capa fija detrás del contenido con la idea de "enviar un mensaje": halos dorados,
     * estrellas que titilan, sobres, aviones de papel, regalos, sellos de lacre y plumas
     * que suben despacio, y de vez en cuando un avión de papel que cruza dejando estela.
     */
    function crearAmbiente(): void {
        if (document.querySelector('.gm-ambient')) return;
        const capa = document.createElement('div');
        // En la portada las secciones tienen fondo propio: allí la capa va por delante
        // del contenido (sin recibir clics) para que los motivos se vean.
        capa.className = document.body.dataset.ambient === 'front' ? 'gm-ambient gm-ambient--front' : 'gm-ambient';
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

        // Motivos de envío y entrega que flotan hacia arriba, repartidos a lo ancho.
        const motivos = ['sobre', 'avion', 'regalo', 'sello', 'pluma', 'carta', 'sobre', 'avion', 'regalo', 'sello', 'carta', 'pluma'];
        motivos.forEach((motivo, i) => {
            const glifo = crear('span', `gm-glyph gm-glyph--${motivo}${i >= 7 ? ' gm-glyph--extra' : ''}`); // los extra se ocultan en el móvil
            const duracion = 38 + (i * 7) % 22;
            glifo.style.setProperty('--x', `${4 + ((i * 41) % 92)}%`);
            glifo.style.setProperty('--size', `${22 + ((i * 7) % 20)}px`);
            glifo.style.setProperty('--dur', `${duracion}s`);
            // Retraso negativo: al cargar ya hay motivos repartidos por toda la altura.
            glifo.style.setProperty('--delay', `${-((i * duracion) / motivos.length) * 1.7}s`);
            glifo.style.setProperty('--sway', `${(i % 2 ? 1 : -1) * (14 + (i % 4) * 8)}px`);
            glifo.style.setProperty('--tilt', `${(i % 3 - 1) * 18}deg`);
            capa.appendChild(glifo);
        });

        document.body.prepend(capa);

        // El avión vuela en su propia capa, por encima del contenido (sin recibir clics),
        // para que su pancarta se lea aunque cruce tarjetas y formularios.
        const cielo = crear('div', 'gm-flight-layer');
        cielo.setAttribute('aria-hidden', 'true');
        document.body.appendChild(cielo);
        programarVuelo(cielo);
    }

    /** Frases que lleva el avión en su pancarta: cosas que la gente se envía. */
    const FRASES_VUELO = [
        'Feliz cumpleaños ✨',
        'Te extraño',
        'Gracias por todo',
        'Eres especial',
        'Para ti, con cariño',
        'Te quiero',
        'Lo lograste 🎉',
        'Feliz aniversario',
        'Pienso en ti',
        'Abre cuando sonrías',
        'Un secreto para ti',
        '¡Sorpresa!',
        'Siempre contigo',
        'Mil gracias',
        'Feliz Navidad 🎄',
        'Nos vemos pronto'
    ];

    /** Un avión de papel cruza la pantalla por una curva, deja una estela punteada y arrastra una pancarta con una frase. */
    function programarVuelo(capa: HTMLElement): void {
        const NS = 'http://www.w3.org/2000/svg';
        let indiceFrase = Math.floor(Math.random() * FRASES_VUELO.length);
        let siguiente: ReturnType<typeof setTimeout> | undefined;

        const volar = (): void => {
            if (sinMovimiento() || document.hidden) {
                siguiente = setTimeout(volar, 8000);
                return;
            }
            const ancho = window.innerWidth;
            const alto = window.innerHeight;
            // Trayectoria casi horizontal con una ondulación suave: así la pancarta se lee bien.
            const deIzquierda = Math.random() > 0.4;
            const y0 = alto * (0.18 + Math.random() * 0.62);
            const y1 = Math.min(alto * 0.9, Math.max(alto * 0.1, y0 + (Math.random() - 0.5) * alto * 0.3));
            const margen = 260; // entra y sale con la pancarta completa fuera de pantalla
            const x0 = deIzquierda ? -margen : ancho + margen;
            const x1 = deIzquierda ? ancho + margen : -margen;
            const cx1 = ancho * (deIzquierda ? 0.33 : 0.67);
            const cx2 = ancho * (deIzquierda ? 0.66 : 0.34);
            const onda = alto * (0.06 + Math.random() * 0.08) * (Math.random() > 0.5 ? 1 : -1);
            const cy1 = y0 - onda;
            const cy2 = y1 + onda;

            const svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('class', 'gm-flight');
            svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);
            svg.setAttribute('preserveAspectRatio', 'none');
            const trazo = document.createElementNS(NS, 'path');
            trazo.setAttribute('d', `M ${x0} ${y0} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x1} ${y1}`);
            trazo.setAttribute('class', 'gm-flight-trail');
            svg.appendChild(trazo);
            const avion = crear('span', 'gm-flight-plane');
            // Pancarta con una frase que el avión arrastra detrás, unida por una cuerda.
            const cuerda = document.createElementNS(NS, 'line');
            cuerda.setAttribute('class', 'gm-flight-rope');
            svg.appendChild(cuerda);
            const pancarta = crear('span', 'gm-flight-banner');
            pancarta.textContent = FRASES_VUELO[indiceFrase++ % FRASES_VUELO.length];
            capa.append(svg, pancarta, avion);
            const anchoPancarta = pancarta.offsetWidth;
            const separacion = 26; // distancia entre la cola del avión y la pancarta

            const largo = trazo.getTotalLength();
            const duracion = Math.max(6000, (ancho + margen * 2) * 6);
            const inicio = performance.now();
            const paso = (ahora: number): void => {
                const t = Math.min((ahora - inicio) / duracion, 1);
                const avance = t; // velocidad constante: entra y sale por fuera de la pantalla
                const punto = trazo.getPointAtLength(avance * largo);
                const delante = trazo.getPointAtLength(Math.min(avance * largo + 2, largo));
                const angulo = Math.atan2(delante.y - punto.y, delante.x - punto.x) * 180 / Math.PI;
                avion.style.transform = `translate(${punto.x}px, ${punto.y}px) rotate(${angulo}deg)`;

                // La pancarta va sobre la estela, detrás del avión y orientada como ella;
                // si el avión va hacia la izquierda se gira 180° para que el texto no quede del revés.
                const recorrido = avance * largo;
                const centro = trazo.getPointAtLength(Math.max(0, recorrido - separacion - anchoPancarta / 2));
                const cola = trazo.getPointAtLength(Math.max(0, recorrido - 12));
                const inicioPancarta = trazo.getPointAtLength(Math.max(0, recorrido - separacion));
                const giro = Math.atan2(cola.y - centro.y, cola.x - centro.x) * 180 / Math.PI;
                const volteada = giro > 90 || giro < -90;
                const legible = volteada ? giro + 180 : giro;
                // El extremo recto de la pancarta es siempre el que va atado al avión.
                pancarta.classList.toggle('is-towed-right', !volteada);
                pancarta.style.transform = `translate(${centro.x}px, ${centro.y}px) translate(-50%, -50%) rotate(${legible}deg)`;
                cuerda.setAttribute('x1', String(cola.x));
                cuerda.setAttribute('y1', String(cola.y));
                cuerda.setAttribute('x2', String(inicioPancarta.x));
                cuerda.setAttribute('y2', String(inicioPancarta.y));
                pancarta.style.opacity = recorrido < separacion + anchoPancarta ? '0' : '1';
                // La estela se dibuja detrás del avión y se va borrando por la cola.
                mascaraEstela(trazo, largo, avance);
                trazo.style.opacity = String(t > 0.85 ? (1 - t) / 0.15 : 1);
                if (t < 1) requestAnimationFrame(paso);
                else {
                    svg.remove();
                    avion.remove();
                    pancarta.remove();
                }
            };
            requestAnimationFrame(paso);
            // Un vuelo cada pocos segundos: el siguiente sale entre 2,5 y 6 s después de que aterrice este.
            siguiente = setTimeout(volar, duracion + 2500 + Math.random() * 3500);
        };

        siguiente = setTimeout(volar, 1200);
        window.addEventListener('pagehide', () => clearTimeout(siguiente));
    }

    /** Muestra solo el tramo de estela ya recorrido, con la cola desvaneciéndose. */
    function mascaraEstela(trazo: SVGPathElement, largo: number, avance: number): void {
        const recorrido = avance * largo;
        const cola = Math.max(0, recorrido - largo * 0.45);
        // Patrón: hueco hasta la cola, punteado hasta el avión, hueco hasta el final.
        const puntos: number[] = [0, cola];
        for (let d = cola; d < recorrido; d += 11) puntos.push(2, 9);
        puntos.push(0, largo);
        trazo.style.strokeDasharray = puntos.join(' ');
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
