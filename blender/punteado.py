"""Genera blender/texturas/nogal_punteado_nor.jpg: el relieve del nogal con el punteado de la cacha encima.

Uso: python blender/punteado.py
Con uv_caja a 0,15 m por repetición, 1024 px son 150 mm: un hoyuelo de ~1 mm ocupa unos 7 px.
La convolución va por FFT, así que el patrón se repite sin costura.
"""
import os

import numpy as np
from PIL import Image

TEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "texturas")
N = 1024
HOYUELOS = 22000      # un hoyuelo cada ~1 mm²
SIGMA_PX = 1.8        # radio del hoyuelo
FUERZA = 4.5          # inclinación de las paredes del hoyuelo en el mapa de normales

rng = np.random.default_rng(10)
impulsos = np.zeros((N, N))
np.add.at(impulsos, (rng.integers(0, N, HOYUELOS), rng.integers(0, N, HOYUELOS)), 1.0)

y, x = np.mgrid[0:N, 0:N]
dy, dx = np.minimum(y, N - y), np.minimum(x, N - x)
nucleo = np.exp(-(dx ** 2 + dy ** 2) / (2 * SIGMA_PX ** 2))
altura = -np.real(np.fft.ifft2(np.fft.fft2(impulsos) * np.fft.fft2(nucleo)))
altura /= np.abs(altura).max()

# pendientes con vecinos que dan la vuelta (sin costura); filas hacia abajo = v hacia abajo
gx = (np.roll(altura, -1, 1) - np.roll(altura, 1, 1)) / 2
gv = -(np.roll(altura, -1, 0) - np.roll(altura, 1, 0)) / 2

madera = np.asarray(Image.open(os.path.join(TEX, "nogal_aceitado_nor.jpg")).convert("RGB"), dtype=float) / 255 * 2 - 1
n = madera.copy()
n[..., 0] += -FUERZA * gx
n[..., 1] += -FUERZA * gv          # convención OpenGL: verde hacia +v
n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n + 1) / 2 * 255).clip(0, 255).astype(np.uint8)).save(os.path.join(TEX, "nogal_punteado_nor.jpg"), quality=92)
print("hecho", os.path.join(TEX, "nogal_punteado_nor.jpg"))
