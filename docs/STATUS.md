# Estado

## Publicado (2026-12-02)

Repo público, demo en `alvaroalcaraz.com/galeria/` y ficha con captura en el portfolio (verificadas en preview y producción, sin errores de consola), breve en el perfil de GitHub. Texturas de normal y rugosidad a 512 px: el glb pesa 3,5 MB. Pendiente: reel de la ficha con how-to-make-promo-video.

## Hito 1: bloqueo en gris (cerrado, 2026-12-02)

Paso Blender → glb → web validado. Escala y encuadre aprobados por Álvaro.

## Hito 2: lógica de tiro (cerrado, 2026-12-02)

Puntería con captura de puntero, inercia y temblor que crece con el cansancio; disparo con retardo de salida; puntuación decimal ISSF; monitor con zoom, serie de 10 y total. Pistola reglada para apuntar a la zona del 6 (corrección de Álvaro).

## Hito 3: pistola tipo Evo 10 y mecanismo (cerrado, 2026-12-02)

Cámara de carga aprobada por Álvaro: vista superior desde el lado derecho con el horizonte recto, boca a la derecha, lata delante. Cansancio de puntería: el temblor se dispara a partir de los 2 s (×2,8 a los 3 s, ×7 a los 4 s).

Hecho: modelo a partir de la foto (cacha con su silueta, armazón, guardamonte, camisa con ventanas, cilindro con anillo, miras), palanca arriba a la izquierda unida al cerrojo, ventana de carga, soporte de carga y balín wadcutter. En la web: vista de carga con viaje de cámara, la palanca arrastra el cerrojo y el cerrojo empuja el balín al cañón.

Correcciones de Álvaro aplicadas: palanca más fina con pivote atrás (se levanta hacia el tirador), canal y cerrojo en negro, balín wadcutter, cámara de carga casi cenital (la palanca ya no tapa).

Física hecha: el balín se arrastra apoyado en las superficies, choca con las piezas (cajas orientadas de cada malla, también la palanca y el cerrojo en movimiento), cae, rebota y se asienta en el canal si la palanca está abierta. La palanca se arrastra (o se abre y cierra con un clic).

## Hito 5: detalle de la pistola (cerrado, 2026-12-02, aprobado por Álvaro)

Cacha anatómica: silueta de la foto + apoyapulgar + abultamiento de la palma + reposamanos, fundidos por remallado de vóxeles (1,5 mm), suavizados y diezmados. Punteado en el mapa de normales (`blender/punteado.py`), nogal más oscuro. Camisa casi redonda (bisel de 6,5 mm).

## Hito 4: materiales (cerrado, 2026-12-02, aprobado por Álvaro)

Texturas CC0 aplicadas (roble, nogal aceitado, hormigón gris, enlucido) y luz de la web con menos ambiente, foco más marcado y sombras suaves. Comprobado en capturas de la web: sin errores de consola. El glb pesa 8 MB por las texturas a 1k (si se publica, bajar normal y rugosidad a 512 px). La junta vertical del tablero es de la propia chapa y se queda.
