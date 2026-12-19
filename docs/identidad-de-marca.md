# Identidad de marca

Golden Message crea mensajes que se revelan en el momento justo. La marca lo cuenta con una sola idea: **un sobre que se abre y deja salir un destello**. El tono es íntimo y elegante, como una carta escrita a mano, con el oro como color de lo especial.

Todos los archivos están en [`frontend/assets/brand/`](../frontend/assets/brand/) y se sirven en `/assets/brand/…`.

## Logotipo

| Archivo | Uso |
| --- | --- |
| `logo-horizontal-oscuro.svg` | Logotipo principal con lema, sobre fondos oscuros |
| `logo-horizontal-claro.svg` | Logotipo principal con lema, sobre fondos claros |
| `logo-horizontal-*-sin-lema.svg` | Cabeceras y tamaños pequeños (por debajo de 200 px de ancho) |
| `logo-vertical-oscuro.svg` / `logo-vertical-claro.svg` | Portadas, pantallas de carga, redes sociales |
| `logo-simbolo.svg` / `logo-simbolo-claro.svg` | Símbolo solo, en oro para fondo oscuro o claro |
| `logo-simbolo-mono.svg` | Símbolo en un color (`currentColor`): sellos, impresión, máscaras CSS |
| `logo-icono.svg` | Ícono de app: símbolo sobre baldosa negra cálida |

**Símbolo.** Sobre con la solapa abierta y una estrella de cuatro puntas que sale de él: el mensaje que se revela. El trazo es redondeado y del mismo grosor que la estrella, para que se lea bien incluso a 16 px.

**Logotipo.** "Golden Message" en Cormorant Garamond SemiBold (600). El lema "MENSAJES QUE SE RECUERDAN" va en Inter SemiBold, en mayúsculas y con espaciado amplio. Los textos de los SVG están convertidos a trazados, así que no dependen de que la fuente esté instalada.

**Reglas.**
- Deja alrededor del logotipo un espacio libre igual a la altura de la estrella.
- Tamaño mínimo: símbolo de 16 px, logotipo horizontal de 120 px de ancho (sin lema).
- No cambies los colores fuera de la paleta, no estires el logotipo, no le añadas sombras ni contornos, y no lo pongas sobre fotos sin un velo oscuro debajo.

## Color

| Rol | Oscuro (por defecto) | Claro |
| --- | --- | --- |
| Fondo | `#0e0d0b` negro cálido | `#f7f4ee` marfil |
| Superficie | `#17150f` | `#ffffff` |
| Texto | `#f4efe6` | `#15130f` |
| Texto secundario | `#a39e93` | `#6b665c` |
| Oro (acento) | `#c9a45c` | `#a8843a` |
| Oro hover | `#ddbb78` | `#8f6f2c` |
| Oro profundo | `#9c7a3c` | `#7a5d24` |
| Degradado de marca | `#9c7a3c → #c9a45c → #e8d3a2` | `#8f6f2c → #a8843a → #c9a45c` |

El oro se usa con medida: acentos, botones principales, el símbolo y palabras destacadas. Nunca para bloques grandes de texto. Los valores viven en [`frontend/styles/core/tokens.css`](../frontend/styles/core/tokens.css) como variables `--gm-*`.

## Tipografía

- **Títulos y marca:** Cormorant Garamond 500–700, con la cursiva para la palabra emotiva de un titular ("*en el momento exacto*").
- **Interfaz y texto:** Inter 400–700.
- **Etiquetas:** Inter 600 en mayúsculas, 0,75 rem, espaciado de 0,18 em, en oro.

## Voz

Cercana, cálida y breve. Habla de tú. Promete momentos, no funciones: "Las palabras correctas, en el momento exacto." antes que "Programa mensajes con fecha de caducidad".

## Íconos y web

- `favicon.ico` (16, 32 y 48 px), también servido en `/favicon.ico`.
- `apple-touch-icon.png` (180 px), `icon-192.png`, `icon-512.png` e `icon-maskable-512.png` para Android y la instalación como app.
- `site.webmanifest` con nombre, colores e íconos.
- `og-image.png` (1200 × 630) para la vista previa al compartir el enlace.

Todas las páginas enlazan estos archivos en su `<head>`. En la interfaz, la clase `.gm-monogram` pinta el símbolo en una baldosa y `.gm-logo-mark` lo pinta en línea con el color del texto; las dos usan `logo-simbolo-mono.svg` como máscara, así que toman el oro del tema activo.
