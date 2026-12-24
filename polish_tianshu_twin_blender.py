import bpy
import os

ROOT = r"E:\联通黑客送"
OUT = os.path.join(ROOT, "blender_assets")
BLEND = os.path.join(OUT, "unicom-tianshu-six-zone-agent-hq.blend")

bpy.ops.wm.open_mainfile(filepath=BLEND)
scene = bpy.context.scene

if scene.world and scene.world.use_nodes:
    background = next((node for node in scene.world.node_tree.nodes if node.type == "BACKGROUND"), None)
    if background:
        background.inputs["Strength"].default_value = 0.38

try:
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
except Exception as error:
    print("Color look unavailable:", error)

try:
    scene.eevee.use_gtao = True
    scene.eevee.gtao_distance = 0.85
    scene.eevee.gtao_quality = 1.25
except Exception as error:
    print("Ambient occlusion unavailable:", error)

scene.render.resolution_percentage = 85
scene.render.filepath = os.path.join(OUT, "unicom-tianshu-six-zone-preview.png")
scene.frame_set(42)
bpy.ops.wm.save_as_mainfile(filepath=BLEND)
bpy.ops.render.render(write_still=True)
print("POLISHED_BLEND", BLEND)
print("PREVIEW", scene.render.filepath)
