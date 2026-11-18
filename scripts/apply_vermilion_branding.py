"""
Velarion Vermilion Branding Asset Generator.
Incorporates signature Cinnabar Vermilion into official Velarion brand assets:
- Emblem mark rendered in luminous vermilion (#FF543E) for dark backdrops.
- Emblem mark rendered in rich imperial vermilion (#E34234) for light backdrops.
- Generates synchronized PNG and WebP assets across public/, dashboard/static/, and dist/.
- Zero emojis per system rule.
"""

import os
from PIL import Image
import numpy as np

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Vermilion Color Palettes
# Luminous Cinnabar for Dark backdrops (#FF543E / RGB 255, 84, 62)
DARK_VERMILION = np.array([255, 84, 62], dtype=np.uint8)
# Rich Imperial Cinnabar for Light backdrops (#E34234 / RGB 227, 66, 52)
LIGHT_VERMILION = np.array([227, 66, 52], dtype=np.uint8)

def colorize_emblem(arr, split_col, vermilion_color):
    """Recolor the emblem portion (cols 0..split_col) with vermilion, leaving text intact."""
    out = arr.copy()
    mask = (out[:, :split_col, 3] > 0)
    for c in range(3):
        out[:, :split_col, c] = np.where(mask, vermilion_color[c], out[:, :split_col, c])
    return out

def colorize_all(arr, vermilion_color):
    """Recolor all opaque pixels in image with vermilion."""
    out = arr.copy()
    mask = (out[:, :, 3] > 0)
    for c in range(3):
        out[:, :, c] = np.where(mask, vermilion_color[c], out[:, :, c])
    return out

def save_variants(image, base_path_no_ext, make_webp=True):
    png_path = base_path_no_ext + ".png"
    webp_path = base_path_no_ext + ".webp"
    image.save(png_path, format="PNG")
    print(f"Saved: {os.path.relpath(png_path, BASE_DIR)}")
    if make_webp:
        image.save(webp_path, format="WEBP", quality=95)
        print(f"Saved: {os.path.relpath(webp_path, BASE_DIR)}")

def main():
    print("=== Generating Official Velarion Vermilion Branding Assets ===")
    
    # 1. PROCESS PUBLIC DIRECTORY (split_col = 369)
    pub_dir = os.path.join(BASE_DIR, "public")
    pub_dark_src = os.path.join(pub_dir, "velarion_brand_dark.png")
    pub_navy_src = os.path.join(pub_dir, "velarion_brand_navy.png")
    pub_emblem_dark_src = os.path.join(pub_dir, "velarion_emblem_dark.png")

    # Load baseline
    im_pub_dark = Image.open(pub_dark_src)
    arr_pub_dark = np.array(im_pub_dark)

    im_pub_navy = Image.open(pub_navy_src)
    arr_pub_navy = np.array(im_pub_navy)

    im_pub_emblem = Image.open(pub_emblem_dark_src)
    arr_pub_emblem = np.array(im_pub_emblem)

    # A. Public Brand Dark: Vermilion Emblem + Warm Ivory Typography
    arr_pub_brand_dark = colorize_emblem(arr_pub_dark, 369, DARK_VERMILION)
    img_pub_brand_dark = Image.fromarray(arr_pub_brand_dark)
    save_variants(img_pub_brand_dark, os.path.join(pub_dir, "velarion_brand_dark"))

    # B. Public Brand Navy: Vermilion Emblem + Deep Navy Typography
    arr_pub_brand_navy = colorize_emblem(arr_pub_navy, 369, LIGHT_VERMILION)
    img_pub_brand_navy = Image.fromarray(arr_pub_brand_navy)
    save_variants(img_pub_brand_navy, os.path.join(pub_dir, "velarion_brand_navy"))

    # C. Public Emblems: Standalone Vermilion Emblems
    arr_pub_emblem_dark = colorize_all(arr_pub_emblem, DARK_VERMILION)
    img_pub_emblem_dark = Image.fromarray(arr_pub_emblem_dark)
    save_variants(img_pub_emblem_dark, os.path.join(pub_dir, "velarion_emblem_dark"))

    arr_pub_emblem_navy = colorize_all(arr_pub_emblem, LIGHT_VERMILION)
    img_pub_emblem_navy = Image.fromarray(arr_pub_emblem_navy)
    save_variants(img_pub_emblem_navy, os.path.join(pub_dir, "velarion_emblem_navy"))

    # D. Pure Vermilion Brand Edition
    arr_pub_vermilion_full = colorize_all(arr_pub_dark, DARK_VERMILION)
    img_pub_vermilion_full = Image.fromarray(arr_pub_vermilion_full)
    save_variants(img_pub_vermilion_full, os.path.join(pub_dir, "velarion_brand_vermilion"))

    arr_pub_emblem_vermilion = colorize_all(arr_pub_emblem, DARK_VERMILION)
    img_pub_emblem_vermilion = Image.fromarray(arr_pub_emblem_vermilion)
    save_variants(img_pub_emblem_vermilion, os.path.join(pub_dir, "velarion_emblem_vermilion"))

    # E. App Icon and Apple Touch Icon
    app_dir = os.path.join(BASE_DIR, "app")
    img_pub_emblem_dark.save(os.path.join(app_dir, "icon.png"), format="PNG")
    img_pub_emblem_dark.save(os.path.join(app_dir, "apple-icon.png"), format="PNG")
    print(f"Updated: {os.path.relpath(os.path.join(app_dir, 'icon.png'), BASE_DIR)}")
    print(f"Updated: {os.path.relpath(os.path.join(app_dir, 'apple-icon.png'), BASE_DIR)}")

    # 2. PROCESS DASHBOARD/STATIC DIRECTORY (split_col = 326)
    dash_dir = os.path.join(BASE_DIR, "dashboard", "static")
    dash_dark_src = os.path.join(dash_dir, "velarion_brand_dark.png")
    dash_navy_src = os.path.join(dash_dir, "velarion_brand_navy.png")
    dash_emblem_src = os.path.join(dash_dir, "velarion_emblem_dark.png")

    im_dash_dark = Image.open(dash_dark_src)
    arr_dash_dark = np.array(im_dash_dark)

    im_dash_navy = Image.open(dash_navy_src)
    arr_dash_navy = np.array(im_dash_navy)

    im_dash_emblem = Image.open(dash_emblem_src)
    arr_dash_emblem = np.array(im_dash_emblem)

    arr_dash_brand_dark = colorize_emblem(arr_dash_dark, 326, DARK_VERMILION)
    img_dash_brand_dark = Image.fromarray(arr_dash_brand_dark)
    save_variants(img_dash_brand_dark, os.path.join(dash_dir, "velarion_brand_dark"))

    arr_dash_brand_navy = colorize_emblem(arr_dash_navy, 326, LIGHT_VERMILION)
    img_dash_brand_navy = Image.fromarray(arr_dash_brand_navy)
    save_variants(img_dash_brand_navy, os.path.join(dash_dir, "velarion_brand_navy"))

    arr_dash_emblem_dark = colorize_all(arr_dash_emblem, DARK_VERMILION)
    img_dash_emblem_dark = Image.fromarray(arr_dash_emblem_dark)
    save_variants(img_dash_emblem_dark, os.path.join(dash_dir, "velarion_emblem_dark"))

    arr_dash_vermilion_full = colorize_all(arr_dash_dark, DARK_VERMILION)
    img_dash_vermilion_full = Image.fromarray(arr_dash_vermilion_full)
    save_variants(img_dash_vermilion_full, os.path.join(dash_dir, "velarion_brand_vermilion"))

    arr_dash_emblem_vermilion = colorize_all(arr_dash_emblem, DARK_VERMILION)
    img_dash_emblem_vermilion = Image.fromarray(arr_dash_emblem_vermilion)
    save_variants(img_dash_emblem_vermilion, os.path.join(dash_dir, "velarion_emblem_vermilion"))

    # 3. PROCESS DIST DIRECTORY (sync from dashboard/static)
    dist_dir = os.path.join(BASE_DIR, "dist")
    if os.path.exists(dist_dir):
        save_variants(img_dash_brand_dark, os.path.join(dist_dir, "velarion_brand_dark"))
        save_variants(img_dash_brand_navy, os.path.join(dist_dir, "velarion_brand_navy"))
        save_variants(img_dash_emblem_dark, os.path.join(dist_dir, "velarion_emblem_dark"))
        save_variants(img_dash_vermilion_full, os.path.join(dist_dir, "velarion_brand_vermilion"))
        save_variants(img_dash_emblem_vermilion, os.path.join(dist_dir, "velarion_emblem_vermilion"))

    print("=== Successfully updated all Velarion branding assets with Vermilion! ===")

if __name__ == "__main__":
    main()
