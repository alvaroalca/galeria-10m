# CLAUDE.md — Galería 10 m

Galería de tiro de pistola de aire a 10 m en el navegador. Escena modelada en Blender y exportada a `.glb`; la interacción (cargar, apuntar, disparar, ver el impacto en el monitor de la mesa) en three.js. Proyecto independiente: no se mezcla con ati-100 ni con otros salvo que Álvaro lo decida.

## Estructura

- `blender/escena.py` construye **toda** la escena y exporta `web/galeria.glb` y `blender/escena.blend`. Nada se toca a mano en el `.blend`: se cambia el script y se vuelve a ejecutar.
- `blender/ref/` fotos de referencia de la pistola, fuera de git.
- `web/` sin build: `index.html` + `main.js` con three.js por importmap desde jsDelivr.
- Estado técnico en `docs/STATUS.md`.

## Comandos

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b --factory-startup -P blender/escena.py
python -m http.server 8010 -d web
```

## Publicación

- Repo público `alvaroalca/galeria-10m`. Demo en `alvaroalcaraz.com/galeria/` y ficha en `/projects/galeria-10m/` del portfolio (`C:\Mis Proyectos\pagina web promocion`), breve en el perfil de GitHub.
- La demo del portfolio es una **copia** de `web/` en `public/galeria/`: tras cambiar la web hay que volver a copiarla y desplegar con el flujo dev → main de aquel repo. Bajo su CSP no hay nada en línea (sin `importmap` ni `<style>`), y `connect-src` lleva `blob:` porque GLTFLoader lee las texturas del glb con fetch sobre URLs `blob:`.

## Convenciones

- Unidades en metros. En Blender: +Y hacia el blanco, Z arriba. La línea de tiro es el borde lejano de la mesa (y = 0,6) y el blanco está a 10 m de ella.
- Las piezas que la web necesita tienen nombre fijo: `pistola` (vacío padre), `palanca` (origen en su pivote), `cerrojo` (origen en su cara delantera), `recamara` (ventana de carga), `asiento`, `linea_mira`, `balin`, `caja_balines`, `balines`, `pantalla`, `blanco`, `cam_mesa`, `cam_carga`. Renombrarlas rompe `main.js`.
- Pistola tipo Evo 10, medida sobre `blender/ref/evo10_nivelada.png` a 1 px = 1 mm (la silueta de la cacha sale de esa foto). Marco propio: cañón sobre +Y, ánima en z = 0, recámara en y = 0, línea de mira en z = 21 mm (borde superior del alza = punta del guion). Palanca fina arriba a la izquierda con el pivote atrás, junto al alza: al abrirla la punta sube y acaba inclinada hacia el tirador (corrección de Álvaro), y el cerrojo retrocede 16 mm y deja el canal de la recámara (y de -16 a 0 mm). Canal y cerrojo en negro para que se distingan.
- Física propia del balín (`main.js`): esfera de 4,5 mm contra la caja de cada malla en su marco (cajas orientadas), gravedad, rebote y roce. Las mallas de `SIN_CHOQUE` no chocan (la cacha es cóncava y su caja taparía el canal). En la mano, el balín va apoyado en la superficie que hay bajo el ratón.
- La pistola descansa recta en un soporte sobre la mesa (ánima a 150 mm del tablero). Flujo: mesa (monitor) → carga (`cam_carga`) → puntería → seguimiento → mesa.
- Balín de match (wadcutter): cabeza plana, cintura y falda en cono, sin estriado. Para la física cuenta como esfera de 4,5 mm.
- Puntería: el ojo es el pivote, así que las miras siempre están alineadas y lo que se mueve es el conjunto sobre el blanco. Pistola reglada para apuntar bajo el negro, en la zona del 6: el balín impacta `DESFASE_MM` (34 mm) por encima de la punta del guion, así que apuntar al 6 da un 10.
- Puntuación decimal ISSF pistola aire: `11 - d/8` con `d` = distancia del centro del balín al centro en mm, truncado a décimas, tope 10,9, cero si pasa de 80 mm.
- Blanco ISSF 10 m pistola: 10 de 11,5 mm, +16 mm de diámetro por anillo, negro del 7 hacia dentro. La puntuación sale de esas medidas.
- Materiales: texturas CC0 de Poly Haven a 1k en `blender/texturas/` (color, normal y rugosidad; se incrustan en el glb): tablero `oak_veneer_01`, suelo `concrete_floor_worn_001`, paredes `plastered_wall`, cacha `nogal_aceitado` (la `european_walnut_veneer_04` con el color teñido, ver `escena.py`; su normal lleva el punteado que genera `blender/punteado.py`). Metales y piezas pequeñas, en color liso. UV por proyección de caja en metros (`uv_caja`). Sin logos ni nombre de marca en la pistola.
- Para ver la web sin abrir el navegador: captura con Playwright y Chromium sin ventana (`--use-angle=swiftshader`). Va a pocos fotogramas por segundo, así que hay que esperar a que terminen los viajes de cámara.
