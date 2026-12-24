import bpy
import os
from collections import defaultdict

ROOT = r"E:\联通黑客送"
BLEND = os.path.join(ROOT, "blender_assets", "unicom-tianshu-six-zone-agent-hq.blend")
OUT = os.path.join(ROOT, "blender_assets", "unicom-tianshu-six-zone-webgl.glb")

bpy.ops.wm.open_mainfile(filepath=BLEND)
scene = bpy.context.scene
scene.frame_set(42)
agent_roots = [obj for obj in scene.objects if obj.get("is_independent_sub_agent")]

# Bake each object's own bevel and normal modifiers before joining. If Blender
# applies the active object's bevel after a join, it repeats that bevel across
# all source parts and needlessly inflates the browser payload.
depsgraph = bpy.context.evaluated_depsgraph_get()
for obj in [item for item in scene.objects if item.type == "MESH" and item.modifiers]:
    evaluated = obj.evaluated_get(depsgraph)
    baked_mesh = bpy.data.meshes.new_from_object(
        evaluated,
        depsgraph=depsgraph,
        preserve_all_data_layers=True,
    )
    old_mesh = obj.data
    obj.data = baked_mesh
    for modifier in list(obj.modifiers):
        obj.modifiers.remove(modifier)
    if old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)

def owning_agent(obj):
    parent = obj.parent
    while parent:
        if parent.get("is_independent_sub_agent"):
            return parent
        parent = parent.parent
    return None

def join_meshes(objects, active, target_parent=None):
    objects = [obj for obj in objects if obj and obj.name in bpy.data.objects and obj.type == "MESH"]
    if not objects:
        return None
    if target_parent:
        for obj in objects:
            world = obj.matrix_world.copy()
            obj.parent = target_parent
            obj.matrix_world = world
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    active = active if active in objects else objects[0]
    bpy.context.view_layer.objects.active = active
    if len(objects) > 1:
        bpy.ops.object.join()
    return bpy.context.view_layer.objects.active

# Collapse each robot's many visible armor pieces into one mesh child, while its
# animated root remains independent and retains its six-zone dispatch route.
agent_joined = 0
for root in agent_roots:
    parts = [obj for obj in scene.objects if obj.type == "MESH" and owning_agent(obj) == root]
    if parts:
        result = join_meshes(parts, parts[0], root)
        if result:
            result.name = root.name + " · 合并网格"
            agent_joined += 1

# Static architecture is joined by collection. Material slots remain intact,
# so the six department colors, text, screens and metal finishes are preserved.
static_by_collection = defaultdict(list)
for obj in scene.objects:
    if obj.type == "MESH" and owning_agent(obj) is None:
        collections = list(obj.users_collection)
        if collections:
            static_by_collection[collections[0].name].append(obj)

static_joined = 0
for collection_name, parts in static_by_collection.items():
    result = join_meshes(parts, parts[0])
    if result:
        result.name = "WebGL · " + collection_name
        static_joined += 1

bpy.ops.object.select_all(action="DESELECT")
result = bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    use_selection=False,
    export_animations=True,
    export_cameras=False,
    export_lights=False,
    export_apply=True,
)
print("WEBGL_GLB", OUT)
print("AGENT_ROOTS", len(agent_roots), "AGENT_MESHES", agent_joined)
print("STATIC_COLLECTION_MESHES", static_joined)
print("EXPORT_RESULT", result)
