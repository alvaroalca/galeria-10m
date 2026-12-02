# Galería 10 m

Una galería de tiro de pistola de aire a 10 m en el navegador. Abres la palanca, coges un balín de la lata y lo dejas en el canal de la recámara, cierras y levantas la pistola. Apuntas con alza y guion bajo el negro, con el pulso que se cansa a los pocos segundos, y el monitor de la mesa da el impacto con su valor decimal, como en una galería electrónica.

**Jugar:** [alvaroalcaraz.com/galeria](https://alvaroalcaraz.com/galeria/)

## Cómo está hecho

- La escena entera sale de un script de Blender (`blender/escena.py`): mesa, soporte, lata, monitor, blanco y una pistola de match medida sobre una foto de perfil a 1 px = 1 mm. La cacha es su silueta fundida con apoyapulgar, palma y reposamanos por remallado de vóxeles. Se exporta a glb y nada se toca a mano.
- El balín tiene física propia: una esfera de 4,5 mm contra las cajas orientadas de cada pieza, con gravedad, rebote y roce. La palanca arrastra el cerrojo y el cerrojo empuja el balín al cañón.
- La puntería pivota en el ojo, con inercia y un temblor que crece con el tiempo. El balín sale unos milisegundos después del clic, y lo que se mueva el brazo en ese tiempo cuenta.
- Blanco y puntuación con las medidas ISSF de pistola de aire: 10 de 11,5 mm, 16 mm más de diámetro por anillo y valor decimal `11 - d/8`.
- Texturas CC0 de [Poly Haven](https://polyhaven.com). El punteado de la cacha es un mapa de normales generado (`blender/punteado.py`).

## Ejecutar en local

```
python -m http.server 8000 -d web
```

y abrir `http://localhost:8000`. Para regenerar la escena hace falta Blender 5.2:

```
blender -b --factory-startup -P blender/escena.py
```
