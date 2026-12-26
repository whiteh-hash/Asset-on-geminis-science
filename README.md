# F-22 Raptor — Modelo 3D PBR para videojuegos (GLB)

Modelo 3D procedural de un caza furtivo tipo **F-22 Raptor** listo para motores de videojuegos (Three.js, Unity, Unreal Engine, Godot, Blender) e incluye el visor interactivo web para inspección y exportación.

## Archivo listo para GitHub

- **`public/models/f22-raptor-game-ready.glb`** — Archivo binario glTF 2.0 (`.glb`) con materiales PBR y texturas PNG embebidas directamente.

## Especificaciones del modelo

| Propiedad | Valor |
| --- | --- |
| Triángulos | **72.364** (rango objetivo: 60.000–80.000) |
| Escala | Real 1:1 (metros) · Largo ~18,9 m · Envergadura ~13,56 m |
| Orientación | `+Z` morro · `-Z` cola · `+Y` arriba · `+X` estribor |
| Simetría | *Mirror* geométrico real con inversión de normales (`winding`-safe) |
| Formato | glTF 2.0 binario (`.glb`) con texturas PBR embebidas |

### Geometría incluida
- Fuselaje continuo y facetado (*loft*) con radomo dieléctrico afilado y quiebre *chine*.
- Alas en diamante de perfil supercrítico fino con filetes de encastre integrados y luces de navegación en puntas.
- Dos derivas verticales inclinadas 28° hacia fuera y dos estabilizadores horizontales móviles con ejes de titanio.
- Cabina de burbuja dorada (ITO) con hueco interior, asiento eyectable ACES II, palanca HOTAS, pantallas MFD y HUD.
- Dos tomas de aire *caret* huecas con conducto S-duct interior y álabes de compresor.
- Dos toberas planas 2D con pétalos de empuje vectorial, bordes en diente de sierra, aros de postcombustión e interior hueco.
- Compuertas, bahías de armas con misiles (AIM-120 / AIM-9X), compuerta dorsal de repostaje, líneas de panel y tren de aterrizaje retráctil.

### Animaciones embebidas en el GLB (6 clips)
- `Vuelo` (4,0 s): alabeo, cabeceo suave, trim de estabilizadores y respiración de toberas.
- `Maniobra` (6,0 s): viraje y cabeceo sincronizados con estabilizadores móviles y vectorización 2D.
- `Ciclo_Cabina` (3,6 s): apertura y cierre suave de la cúpula dorada.
- `Ciclo_Bahias` (4,6 s): apertura/cierre de compuertas ventrales bi-plegables y bahías laterales.
- `Ciclo_Tren` (5,2 s): secuencia realista compuertas → extensión de tren → bloqueo → retracción.
- `Toberas_Vector` (3,2 s): ciclo de empuje vectorial en las dos toberas planas 2D.

### Materiales PBR embebidos
- Pintura furtiva gris mate en dos tonos (`Stealth_RAM_TwoTone_Fuselage` / `Wing`) con cintas RAM en diente de sierra, desgaste leve (*noise*), mapa de rugosidad/metalicidad (`metallicRoughnessTexture`) y mapa de normales (`normalTexture`).
- Titanio e inconel quemado por gradiente térmico en toberas (`Burned_Titanium_Nozzle_Outer` / `Inner`).
- Cristal dorado iridiscente en cabina (`Golden_ITO_Canopy_Glass`).

## Uso rápido

### Regenerar el `.glb` desde código
```bash
npm install
npm run export:glb
```
El comando regenera `public/models/f22-raptor-game-ready.glb`.

### Ejecutar el visor 3D interactivo
```bash
npm run dev
```
Atajos de teclado en el visor: `1` Frente · `2` Lado · `3` Arriba · `4` 3/4 · `5` Cuadrícula de 4 vistas · `Espacio` Pausar/reproducir animación · `H` Ocultar/mostrar controles.

## Licencia de los assets

Los modelos 3D, archivos GLB, animaciones, materiales y texturas originales creados por **whiteh-hash** se ofrecen gratuitamente bajo **Creative Commons Atribución-NoComercial 4.0 Internacional (CC BY-NC 4.0)**.

- Puedes usarlos y modificarlos en proyectos gratuitos, siempre dando crédito al creador.
- No está permitido venderlos ni utilizarlos comercialmente bajo esta licencia.
- Atribución requerida: **whiteh-hash** · [Repositorio](https://github.com/whiteh-hash/Asset-on-geminis-science) · [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).

Consulta [LICENSE-ASSETS.md](LICENSE-ASSETS.md) para conocer el alcance, las condiciones y las excepciones. Esta licencia cubre únicamente los assets originales sobre los que el creador tenga derechos suficientes; no concede derechos sobre marcas, diseños ni materiales de terceros. El código fuente y las herramientas del repositorio no quedan cubiertos automáticamente.
