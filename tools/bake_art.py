"""Turns a sculpture photo, its cutout mask and its depth map into the two textures the site uses.
   NAME.webp       colour with transparency
   NAME-maps.webp  2x2 grey sheet: normal x, normal y / gold arrival time, depth
Put NAME.png, NAME_m.npy (mask), NAME_d.npy (depth) and, if you have it, NAME2x.png (upscaled) in art/.
Run from the repo root: python3 tools/bake_art.py god 511,876     (the pixel where the gold starts)
Needs numpy, scipy, scikit-image, opencv-python, pillow. Masks came from BiRefNet, depth from MiDaS, upscaling from Real-ESRGAN."""
import sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
from skimage.graph import MCP_Geometric

name, seed = sys.argv[1], tuple(int(v) for v in sys.argv[2].split(','))  # seed = x,y where the gold starts
src = cv2.imread(f'art/{name}.png')[:, :, ::-1].astype(np.float32) / 255
m = np.load(f'art/{name}_m.npy').clip(0, 1)
d = np.load(f'art/{name}_d.npy')
h, w = m.shape
solid = m > .6

# depth: spread inside values out past the silhouette so the mesh edge doesn't fall off a cliff
idx = ndi.distance_transform_edt(~ndi.binary_erosion(solid, iterations=5), return_distances=False, return_indices=True)
d = ndi.gaussian_filter(d[tuple(idx)], 1.2)
lo, hi = np.percentile(d[solid], [.5, 99.5]); d = ((d - lo) / (hi - lo)).clip(0, 1)

# normals: big shapes from depth, carving detail from shading
lum = src @ np.array([.299, .587, .114], np.float32)
lumf = lum[tuple(idx)]
nx = ny = 0
for z, k in ((ndi.gaussian_filter(d, 3), 330.), (ndi.gaussian_filter(lumf, 1.2) - ndi.gaussian_filter(lumf, 22), 16.), (ndi.gaussian_filter(lumf, 4) - ndi.gaussian_filter(lumf, 60), 26.)):
    nx = nx - ndi.sobel(z, 1) / 8 * k
    ny = ny + ndi.sobel(z, 0) / 8 * k
l = np.sqrt(nx**2 + ny**2 + 1); nx, ny = nx / l, ny / l

# arrival: cheapest path from the seed. Creases and carved edges are fast, open surfaces slow.
detail = np.abs(lumf - ndi.gaussian_filter(lumf, 9)); detail = (ndi.gaussian_filter(detail, 1.5) / np.percentile(detail, 97)).clip(0, 1)
rng = np.random.default_rng(7)
noise = sum(ndi.zoom(rng.random((h // s + 3, w // s + 3)), s, order=3)[:h, :w] * a for s, a in ((90, .5), (34, .3), (12, .2)))
cost = (.12 + (1 - detail) ** 3 * (.35 + 1.5 * noise.clip(0, 1) ** 2)); cost[~ndi.binary_dilation(solid, iterations=3)] = 40
arr, _ = MCP_Geometric(cost).find_costs([(seed[1], seed[0])])
arr = arr[tuple(idx)]
s = np.sort(arr[solid]); arr = np.interp(arr, s[::200], np.linspace(0, 1, len(s[::200])))  # even pace
arr = ndi.gaussian_filter(arr, .7)

g = lambda a: (a.clip(0, 1) * 255).round().astype(np.uint8)
atlas = np.block([[g(nx * .5 + .5), g(ny * .5 + .5)], [g(arr), g(d)]])
Image.fromarray(atlas).convert('RGB').save(f'assets/art/{name}-maps.webp', quality=88, method=6)
try:
    big = Image.open(f'art/{name}2x.png').convert('RGB')
except FileNotFoundError:
    big = Image.fromarray(g(src))
# pull edge colours in from the inside so no grey studio background fringes the cutout
b = np.asarray(big).copy(); M = cv2.resize(m.astype(np.float32), big.size, interpolation=cv2.INTER_CUBIC)
i2 = ndi.distance_transform_edt(~(M > .97), return_distances=False, return_indices=True); b = b[tuple(i2)]
A = g(((M - .25) / .7).clip(0, 1))
Image.merge('RGBA', [*Image.fromarray(b).split(), Image.fromarray(A)]).save(f'assets/art/{name}.webp', quality=84, method=6, exact=True)
