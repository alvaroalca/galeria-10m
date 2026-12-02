"""Construye la galería de 10 m entera y exporta web/galeria.glb.

Uso: blender -b --factory-startup -P blender/escena.py
Unidades en metros. +Y hacia el blanco, Z arriba.
"""
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB = os.path.join(RAIZ, "web", "galeria.glb")
BLEND = os.path.join(RAIZ, "blender", "escena.blend")

MESA_Z = 0.85          # altura del tablero
LINEA_TIRO = 0.6       # borde lejano de la mesa
BLANCO_Y = LINEA_TIRO + 10.0
BLANCO_Z = 1.40        # centro del blanco (reglamento: 1,40 m)

PISTOLA_POS = (0.02, 0.18, MESA_Z + 0.150)   # ánima a 150 mm del tablero, sobre el soporte
LATA_POS = (0.10, 0.20)   # a la derecha de la pistola, en el lado de la cámara de carga
MM = 0.001

# ---------- utilidades ----------

def limpiar():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for col in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.curves):
        for b in list(col):
            col.remove(b)


MATS = {}


def mat(nombre, hexa, rugosidad=0.6, metal=0.0):
    if nombre in MATS:
        return MATS[nombre]
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    r, g, b = (int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5))
    lin = [((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92 for c in (r, g, b)]
    bsdf.inputs["Base Color"].default_value = (*lin, 1)
    bsdf.inputs["Roughness"].default_value = rugosidad
    bsdf.inputs["Metallic"].default_value = metal
    m.diffuse_color = (*lin, 1)
    MATS[nombre] = m
    return m


TEXTURAS = os.path.join(RAIZ, "blender", "texturas")


def mat_textura(nombre, textura, normal=None):
    """Material con las texturas CC0 de Poly Haven en blender/texturas (color, normal y rugosidad a 1k).
    `normal` toma el mapa de normales de otra textura (p. ej. el nogal con punteado)."""
    if nombre in MATS:
        return MATS[nombre]
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nodos, enlaces = m.node_tree.nodes, m.node_tree.links
    bsdf = next(n for n in nodos if n.type == "BSDF_PRINCIPLED")

    def imagen(sufijo, color):
        n = nodos.new("ShaderNodeTexImage")
        origen = normal if (sufijo == "nor" and normal) else textura
        n.image = bpy.data.images.load(os.path.join(TEXTURAS, f"{origen}_{sufijo}.jpg"), check_existing=True)
        n.image.colorspace_settings.name = "sRGB" if color else "Non-Color"
        return n

    enlaces.new(imagen("diff", True).outputs["Color"], bsdf.inputs["Base Color"])
    enlaces.new(imagen("rough", False).outputs["Color"], bsdf.inputs["Roughness"])
    nodo_normal = nodos.new("ShaderNodeNormalMap")
    enlaces.new(imagen("nor", False).outputs["Color"], nodo_normal.inputs["Color"])
    enlaces.new(nodo_normal.outputs["Normal"], bsdf.inputs["Normal"])
    MATS[nombre] = m
    return m


def uv_caja(o, tam, desfase=0.0):
    """UV por proyección de caja en metros: una repetición de la textura cada `tam` m.
    `desfase` corre las UV para que una pieza centrada en su origen caiga dentro de una sola repetición."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    capa = bm.loops.layers.uv.verify()
    for f in bm.faces:
        eje = max(range(3), key=lambda i: abs(f.normal[i]))
        for lazo in f.loops:
            u, v = (c for i, c in enumerate(lazo.vert.co) if i != eje)
            lazo[capa].uv = (u / tam + desfase, v / tam + desfase)
    bm.to_mesh(o.data)
    bm.free()
    return o


def poner(obj, nombre, material=None, padre=None):
    obj.name = nombre
    obj.data.name = nombre
    if material:
        obj.data.materials.append(material)
    if padre:
        obj.parent = padre
    return obj


def aplicar(o, mod):
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)


def biselar(o, ancho, segmentos=3):
    m = o.modifiers.new("bisel", "BEVEL")
    m.width = ancho
    m.segments = segmentos
    m.limit_method = "ANGLE"
    m.harden_normals = False
    aplicar(o, m)
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(40))
    return o


def caja(nombre, tam, pos, material=None, padre=None, rot=(0, 0, 0), bisel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos, rotation=rot)
    o = bpy.context.object
    o.scale = tam
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    poner(o, nombre, material, padre)
    if bisel:
        biselar(o, bisel)
    return o


def cilindro(nombre, r, largo, pos, eje="Z", material=None, padre=None, lados=32, bisel=0.0):
    rot = {"Z": (0, 0, 0), "Y": (math.pi / 2, 0, 0), "X": (0, math.pi / 2, 0)}[eje]
    bpy.ops.mesh.primitive_cylinder_add(vertices=lados, radius=r, depth=largo, location=pos, rotation=rot)
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    poner(o, nombre, material, padre)
    if bisel:
        biselar(o, bisel)
    else:
        for p in o.data.polygons:
            p.use_smooth = True
        o.data.set_sharp_from_angle(angle=math.radians(40))
    return o


def plano(nombre, ancho, alto, pos, rot_x, material=None, padre=None):
    """Plano vertical con UV 0..1; mira hacia -Y cuando rot_x = 90°."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=pos, rotation=(rot_x, 0, 0))
    o = bpy.context.object
    o.scale = (ancho, alto, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return poner(o, nombre, material, padre)


def prisma(nombre, perfil, ancho, x0, material, padre, bisel=0.0):
    """Silueta (Y, Z) en mm extruida en X, centrada en x0 (mm)."""
    me = bpy.data.meshes.new(nombre)
    bm = bmesh.new()
    vs = [bm.verts.new(((x0 - ancho / 2) * MM, y * MM, z * MM)) for y, z in perfil]
    cara = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[cara])
    nuevos = [g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nuevos, vec=(ancho * MM, 0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nombre, me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(material)
    o.parent = padre
    if bisel:
        biselar(o, bisel * MM)
    return o


def tubo(nombre, puntos, radio, material, padre):
    """Alambre redondo por una polilínea de puntos (Y, Z) en mm, en x = 0."""
    cu = bpy.data.curves.new(nombre, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radio
    cu.bevel_resolution = 4
    sp = cu.splines.new("POLY")
    sp.points.add(len(puntos) - 1)
    for p, (y, z) in zip(sp.points, puntos):
        p.co = (0, y * MM, z * MM, 1)
    o = bpy.data.objects.new(nombre, cu)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    o.data.name = nombre
    o.data.materials.append(material)
    o.parent = padre
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o


def vacio(nombre, pos=(0, 0, 0), padre=None):
    o = bpy.data.objects.new(nombre, None)
    bpy.context.collection.objects.link(o)
    o.location = pos
    o.empty_display_size = 0.02
    if padre:
        o.parent = padre
    return o


def camara(nombre, pos, mira, lente, arriba=(0, 0, 1)):
    """Cámara que mira a `mira`; `arriba` es la dirección del mundo que sale hacia arriba en pantalla."""
    cam = bpy.data.cameras.new(nombre)
    cam.lens = lente
    cam.clip_start = 0.01
    cam.clip_end = 50
    o = bpy.data.objects.new(nombre, cam)
    bpy.context.collection.objects.link(o)
    o.location = pos
    atras = (Vector(pos) - Vector(mira)).normalized()
    dcha = Vector(arriba).cross(atras).normalized()
    sube = atras.cross(dcha)
    o.rotation_euler = Matrix((dcha, sube, atras)).transposed().to_euler()
    return o


def unir(objs, nombre):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    return poner(bpy.context.object, nombre)

# ---------- galería ----------

def galeria():
    suelo = mat_textura("suelo_hormigon", "concrete_floor_worn_001")
    pared = mat_textura("pared_enlucida", "plastered_wall")
    tabique = mat("tabique", "#7f8a86", 0.8)
    uv_caja(plano("suelo", 3.0, 13.0, (0, 5.0, 0), 0, suelo), 2.0)
    for lado in (-1, 1):
        uv_caja(caja(f"pared_{'izq' if lado < 0 else 'der'}", (0.1, 13.0, 2.7), (lado * 1.55, 5.0, 1.35), pared), 1.5)
        caja(f"tabique_{'izq' if lado < 0 else 'der'}", (0.04, 1.8, 2.0), (lado * 0.75, -0.3, 1.0), tabique)
    uv_caja(caja("pared_fondo", (3.2, 0.1, 2.7), (0, BLANCO_Y + 0.6, 1.35), pared), 1.5)
    for i, y in enumerate((2.5, 5.0, 7.5)):
        caja(f"cortabalas_{i}", (3.0, 0.04, 0.5), (0, y, 2.45), tabique)


def mesa():
    tablero = mat_textura("mesa_roble", "oak_veneer_01")
    patas = mat("acero_negro", "#202122", 0.4, 0.8)
    # el tablero entero (1 × 0,6 m) en una sola repetición: sin costura visible
    uv_caja(caja("mesa", (1.0, 0.6, 0.03), (0, 0.3, MESA_Z - 0.015), tablero, bisel=0.003), 1.0, desfase=0.5)
    for x in (-0.46, 0.46):
        for y in (0.04, 0.56):
            caja(f"pata_{x:+.0f}{y:.0f}", (0.04, 0.04, MESA_Z - 0.03), (x, y, (MESA_Z - 0.03) / 2), patas)


def monitor():
    carcasa = mat("carcasa_monitor", "#2a2c2e", 0.5)
    pantalla = mat("pantalla", "#0e1a14", 0.3)
    base = (-0.30, 0.38)
    inclina = math.radians(15)
    caja("monitor_pie", (0.03, 0.03, 0.14), (base[0], base[1] + 0.02, MESA_Z + 0.07), carcasa)
    caja("monitor_base", (0.12, 0.10, 0.01), (base[0], base[1] + 0.02, MESA_Z + 0.005), carcasa, bisel=0.002)
    centro = (base[0], base[1], MESA_Z + 0.20)
    caja("monitor", (0.28, 0.02, 0.19), centro, carcasa, rot=(-inclina, 0, 0), bisel=0.004)
    normal = Vector((0, -math.cos(inclina), math.sin(inclina)))
    pos = Vector(centro) + normal * 0.0112
    plano("pantalla", 0.26, 0.17, pos, math.pi / 2 - inclina, pantalla)


def blanco():
    carton = mat("cartulina", "#f3f3f0", 0.9)
    trampa = mat("cajeton", "#1d1e1f", 0.6, 0.5)
    caja("cajeton", (0.36, 0.12, 0.36), (0, BLANCO_Y + 0.07, BLANCO_Z), trampa)
    plano("blanco", 0.17, 0.17, (0, BLANCO_Y, BLANCO_Z), math.pi / 2, carton)
    caja("soporte_blanco", (0.05, 0.05, BLANCO_Z - 0.18), (0, BLANCO_Y + 0.07, (BLANCO_Z - 0.18) / 2), trampa)

# ---------- balín y lata ----------

# balín de match (wadcutter), perfil (radio, y) en mm con la cabeza plana hacia +Y:
# banda de cabeza, cintura y falda en cono hasta la base, sin el estriado
PERFIL_BALIN = [(0, 2.7), (2.0, 2.7), (2.25, 2.5), (2.25, 1.6), (1.8, 1.25), (1.6, 1.0),
                (2.25, -2.7), (2.15, -2.8), (0, -2.8)]


def malla_balin(nombre, material):
    me = bpy.data.meshes.new(nombre)
    bm = bmesh.new()
    vs = [bm.verts.new((r * MM, y * MM, 0)) for r, y in PERFIL_BALIN]
    aristas = [bm.edges.new((a, b)) for a, b in zip(vs, vs[1:])]
    bmesh.ops.spin(bm, geom=vs + aristas, axis=(0, 1, 0), cent=(0, 0, 0), angle=2 * math.pi, steps=14)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(nombre, me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(material)
    return o


def caja_balines():
    lata = mat("lata", "#8c9196", 0.35, 0.9)
    plomo = mat("plomo", "#6d7073", 0.45, 0.7)
    cx, cy = LATA_POS
    # lata abierta: fondo y pared (hueca, para que se vean los balines)
    cilindro("caja_balines", 0.033, 0.003, (cx, cy, MESA_Z + 0.0015), material=lata, lados=48)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.033, depth=0.022, location=(cx, cy, MESA_Z + 0.011),
                                        end_fill_type="NOTHING")
    pared = poner(bpy.context.object, "lata_pared", lata)
    sol = pared.modifiers.new("grosor", "SOLIDIFY")
    sol.thickness = 0.0008
    aplicar(pared, sol)
    for p in pared.data.polygons:
        p.use_smooth = True
    # tapa al lado de la lata, en el lado contrario a la pistola para no pisar el soporte
    lado = 1 if cx >= PISTOLA_POS[0] else -1
    cilindro("tapa_balines", 0.034, 0.006, (cx + lado * 0.075, cy + 0.03, MESA_Z + 0.003), material=lata, lados=48,
             bisel=0.001)
    # balines de pie (punta arriba) en una sola malla
    piezas = []
    for i in range(-3, 4):
        for j in range(-3, 4):
            if i * i + j * j > 10:
                continue
            b = malla_balin("b", plomo)
            b.location = (cx + i * 0.0068 + (j % 2) * 0.0034, cy + j * 0.0059, MESA_Z + 0.003 + 0.0028)
            b.rotation_euler = (math.pi / 2, 0, 0)
            piezas.append(b)
    for b in piezas:
        bpy.context.view_layer.objects.active = b
        b.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    unir(piezas, "balines")
    # plantilla del balín que se coge: punta en +Y de su malla, de pie por la rotación del objeto
    b = malla_balin("balin", plomo)
    b.location = (cx + 0.05, cy - 0.03, MESA_Z + 0.0028)
    b.rotation_euler = (math.pi / 2, 0, 0)

# ---------- pistola ----------

# silueta de la cacha medida en la foto nivelada (blender/ref/evo10_nivelada.png), mm
# (la parte alta se recorta por detrás de la ventana de carga para que se vea el cajón)
PERFIL_CACHA = [(9, -9), (9, -42), (5, -63), (-14, -69), (-18, -80), (-37, -98), (-37, -107), (-27, -113),
                (-33, -125), (-75, -125), (-124, -110), (-129, -83), (-115, -74), (-111, -65), (-94, -53),
                (-70, -50), (-56, -44), (-45, -35), (-41, -26), (-42, -17), (-48, -8), (-82, 1), (-81, 4), (-92, 7),
                (-24, 7), (-24, -9)]
PERFIL_ARMAZON = [(-2, -8), (82, -8), (82, -30), (70, -46), (58, -46), (50, -27), (12, -27), (4, -16)]


def cacha(p, nogal, m):
    """Cacha anatómica: la silueta de la foto más apoyapulgar (izquierda), abultamiento de la palma
    (derecha) y reposamanos, fundidos en un solo volumen (remallado por vóxeles) y suavizados."""
    base = prisma("cacha", PERFIL_CACHA, 40, 0, nogal, p)
    pulgar = caja("apoyapulgar", m(16, 50, 9), m(-26, -32, -40), nogal, p)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1, location=m(15, -64, -72))
    palma = bpy.context.object
    palma.scale = m(9, 30, 34)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    palma.parent = p
    repisa = caja("reposamanos", m(58, 95, 12), m(2, -80, -119), nogal, p)
    o = unir([base, pulgar, palma, repisa], "cacha")
    for tipo, ajustes in (("REMESH", {"mode": "VOXEL", "voxel_size": 0.0015}),
                          ("SMOOTH", {"factor": 0.8, "iterations": 12}),
                          ("DECIMATE", {"ratio": 0.2})):
        mod = o.modifiers.new(tipo.lower(), tipo)
        for k, v in ajustes.items():
            setattr(mod, k, v)
        aplicar(o, mod)
    for poly in o.data.polygons:
        poly.use_smooth = True
    o.data.materials.clear()
    o.data.materials.append(nogal)
    return uv_caja(o, 0.15)


def pistola():
    """Pistola tipo Evo 10 en su marco propio: cañón sobre +Y, ánima en z = 0, mm de la foto."""
    plata = mat("aluminio_plata", "#c9ccce", 0.28, 1.0)
    acero = mat("acero_negro", "#202122", 0.4, 0.8)
    negro = mat("anodizado_negro", "#161718", 0.45, 0.6)
    # european_walnut_veneer_04 de Poly Haven con el color teñido a nogal aceitado (×0,52 ×0,38 ×0,29 en RGB):
    # el chapado en crudo sale casi blanco. El punteado de la cacha va en su mapa de normales
    # (blender/punteado.py lo genera a partir del de la madera).
    nogal = mat_textura("nogal", "nogal_aceitado", normal="nogal_punteado")

    p = vacio("pistola")
    m = lambda *v: tuple(a * MM for a in v)

    cacha(p, nogal, m)
    prisma("armazon", PERFIL_ARMAZON, 22, 0, plata, p, bisel=2)

    # cajón tras la recámara, con la ventana de carga abierta arriba a la izquierda
    caja("cajon", m(22, 54, 18), m(0, -43, 1), plata, p, bisel=0.002)
    # canal de la recámara en negro, abierto por arriba (paredes bajas) para que se distinga el balín
    caja("cajon_fondo", m(22, 16, 5), m(0, -8, -5.5), negro, p)
    for lado in (-1, 1):
        caja(f"cajon_pared_{'izq' if lado < 0 else 'der'}", m(6, 16, 4), m(lado * 8, -8, -1), negro, p)

    # camisa del cañón con ventanas laterales
    camisa = caja("camisa", m(20, 316, 20), m(0, 158, 0), plata, p, bisel=0.0065)   # casi redonda arriba y abajo
    for i in range(5):
        hueco = caja(f"hueco_{i}", m(30, 40, 4), m(0, 50 + i * 48 + 20, 0))
        b = camisa.modifiers.new(f"hueco_{i}", "BOOLEAN")
        b.operation = "DIFFERENCE"
        b.object = hueco
        aplicar(camisa, b)
        bpy.data.objects.remove(hueco)
    cilindro("cana", 0.0045, 0.30, m(0, 165, 0), "Y", acero, p, lados=16)
    cilindro("boca", 0.003, 0.0012, m(0, 316.4, 0), "Y", negro, p, lados=16)

    cilindro("cilindro_aire", 0.0155, 0.195, m(0, 179.5, -28), "Y", plata, p, lados=48, bisel=0.003)
    cilindro("anillo_cilindro", 0.0158, 0.015, m(0, 74.5, -28), "Y", negro, p, lados=48)

    caja("guion_base", m(10, 14, 3), m(0, 300, 11.5), negro, p, bisel=0.001)
    caja("guion", m(3.5, 8, 11), m(0, 301, 15.5), negro, p)
    caja("alza", m(24, 20, 10), m(0, -83, 12), negro, p, bisel=0.001)
    for lado in (-1, 1):
        caja(f"alza_hoja_{'izq' if lado < 0 else 'der'}", m(10, 6, 4), m(lado * 7, -76, 19), negro, p)

    caja("gatillo", m(4, 6, 20), m(0, 22, -38), negro, p, bisel=0.001)
    tubo("guardamonte", [(70, -44), (66, -60), (56, -67), (22, -67), (12, -60), (8, -48)], 0.0025, plata, p)

    # palanca de carga arriba a la izquierda: pivote atrás, junto al alza; la punta sube hacia el tirador.
    # Silueta (Y, Z) relativa al pivote: barra fina que se estrecha y pestaña de agarre en la punta.
    perfil_palanca = [(-3, -2.5), (52, -2.5), (56, -1), (56, 4), (52, 6.5), (47, 6.5), (44, 2.5), (3, 2.5), (-3, 1)]
    palanca = prisma("palanca", perfil_palanca, 4, 0, plata, None, bisel=0.8)
    palanca.parent = p
    palanca.location = m(-13.5, -68, 12)
    cilindro("palanca_eje", 0.0025, 0.007, m(-13.5, -68, 12), "X", negro, p, lados=20)

    # cerrojo: cilindro interior con el origen en su cara delantera; al abrir retrocede 16 mm
    cerrojo = cilindro("cerrojo", 0.0045, 0.045, (0, 0, 0), "Y", negro, lados=24)
    cerrojo.data.transform(Matrix.Translation((0, -0.0225, 0)))
    cerrojo.parent = p
    cerrojo.location = (0, 0, 0)

    vacio("recamara", m(0, -8, 0), p)        # donde se suelta el balín, en la ventana
    vacio("asiento", m(0, 3, 0), p)          # donde queda el balín empujado al cañón
    vacio("linea_mira", m(0, -76, 21), p)    # borde superior del alza = punta del guion

    p.location = PISTOLA_POS
    return p


def soporte():
    """Apoyo de carga: placa, dos horquillas bajo el cilindro y taco bajo la cacha."""
    negro = mat("soporte", "#2c2e30", 0.55, 0.3)
    x0, y0, z0 = PISTOLA_POS
    caja("soporte_placa", (0.07, 0.40, 0.008), (x0, y0 + 0.08, MESA_Z + 0.004), negro, bisel=0.002)
    fondo_cilindro = z0 - 0.028 - 0.0155
    for i, dy in enumerate((0.12, 0.25)):
        alto = fondo_cilindro - (MESA_Z + 0.008) - 0.004
        caja(f"soporte_poste_{i}", (0.012, 0.012, alto), (x0, y0 + dy, MESA_Z + 0.008 + alto / 2), negro)
        for lado in (-1, 1):
            caja(f"soporte_horquilla_{i}{lado}", (0.004, 0.012, 0.022),
                 (x0 + lado * 0.012, y0 + dy, fondo_cilindro + 0.006), negro, rot=(0, lado * 0.6, 0))
    fondo_cacha = z0 - 0.125 - 0.002
    alto = fondo_cacha - (MESA_Z + 0.008)
    caja("soporte_taco", (0.05, 0.06, alto), (x0, y0 - 0.07, MESA_Z + 0.008 + alto / 2), negro, bisel=0.002)


def main():
    limpiar()
    galeria()
    mesa()
    caja_balines()
    monitor()
    blanco()
    pistola()
    soporte()
    x0, y0, z0 = PISTOLA_POS
    camara("cam_mesa", (0.12, -0.55, 1.55), (0, 0.3, MESA_Z), 32)
    # desde la izquierda y por encima: se ven la ventana de carga, la palanca y la lata
    # desde la derecha y por encima: la palanca (izquierda) queda detrás de la ventana al abrirse
    # vista superior desde el lado derecho con el horizonte recto (petición de Álvaro): la pistola
    # cruza la pantalla con la boca a la derecha, la lata queda delante y la palanca sube de perfil
    mira_carga = ((x0 + LATA_POS[0]) / 2, y0 - 0.03, MESA_Z + 0.11)
    camara("cam_carga", (mira_carga[0] + 0.23, mira_carga[1] - 0.02, mira_carga[2] + 0.32), mira_carga, 30)
    camara("cam_blanco", (0, 0.0, 1.45), (0, BLANCO_Y, BLANCO_Z), 400)
    bpy.context.scene.camera = bpy.data.objects["cam_carga"]

    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", export_cameras=True,
                              export_lights=False, export_yup=True, export_apply=True)
    print("EXPORTADO", GLB)


main()
