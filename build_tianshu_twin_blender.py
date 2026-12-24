import bpy
import math
import os
from mathutils import Vector

ROOT = r"E:\联通黑客送"
OUT = os.path.join(ROOT, "blender_assets")
os.makedirs(OUT, exist_ok=True)

# Start from a clean, dedicated scene. The original Blender startup file is untouched.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.name = "Unicom Tianshu | Six-Zone Agent HQ"

def new_collection(name):
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    return collection

COL_STAGE = new_collection("01 · 圆形总部平台")
COL_ZONES = new_collection("02 · 六大业务工区")
COL_AGENTS = new_collection("03 · 数字员工与子 Agent")
COL_HQ = new_collection("04 · 中央调度台")
COL_CITY = new_collection("05 · 城市背景与绿化")
COL_LIGHTS = new_collection("06 · 灯光与镜头")

def move_to_collection(obj, collection):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)
    return obj

def rgb(hex_value):
    h = hex_value.lstrip("#")
    return tuple(int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))

def material(name, color, metallic=0.0, roughness=0.38, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb(color), 1.0)
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*rgb(color), 1.0)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    if emission:
        if "Emission Color" in shader.inputs:
            shader.inputs["Emission Color"].default_value = (*rgb(emission), 1.0)
            shader.inputs["Emission Strength"].default_value = emission_strength
        elif "Emission" in shader.inputs:
            shader.inputs["Emission"].default_value = (*rgb(emission), 1.0)
    return mat

M = {}
M["porcelain"] = material("陶瓷白 · 珍珠漆", "#EAF3F6", .22, .24)
M["white"] = material("冰川白", "#F8FBFC", .05, .28)
M["silver"] = material("拉丝银", "#A9BCC7", .72, .29)
M["steel"] = material("钛灰蓝", "#657E8E", .78, .31)
M["floor"] = material("浅雾蓝地坪", "#DCEAF0", .14, .42)
M["floor_alt"] = material("冷白地坪", "#F6F9FA", .12, .39)
M["navy"] = material("调度屏 · 深海蓝", "#112A40", .38, .2)
M["screen"] = material("屏幕玻璃", "#153B55", .25, .16)
M["screen_cyan"] = material("屏幕青光", "#58C7E0", .15, .22, "#40C8E5", 1.7)
M["cyan"] = material("光纤青", "#59BED6", .42, .24, "#4DC2DE", .8)
M["blue"] = material("光纤蓝", "#548ED0", .38, .25, "#477DCE", .55)
M["amber"] = material("调度琥珀", "#E8A451", .28, .3, "#F3A648", .65)
M["gold"] = material("暖金属", "#C99A52", .72, .3)
M["wood"] = material("浅胡桃木", "#C9AE83", .08, .34)
M["graphite"] = material("石墨关节", "#344D5E", .62, .29)
M["visor"] = material("机器人面罩", "#10293D", .52, .16)
M["led"] = material("状态指示灯", "#7DE1C1", .08, .22, "#5DE0B5", 2.0)
M["leaf"] = material("绿化叶片", "#78A783", .04, .62)
M["leaf_light"] = material("嫩叶", "#A8C9A6", .02, .55)
M["city"] = material("远景建筑 · 雾蓝", "#B6CBD5", .12, .48)
M["city_alt"] = material("远景建筑 · 银灰", "#D0DDE2", .1, .52)

zone_names = [
    "政企客户服务",
    "网络运维与故障处置",
    "客服与营销提效",
    "数据治理与分析",
    "内部办公与员工服务",
    "开放创新",
]
zone_subtitles = [
    "企业开网 · 需求校验",
    "告警研判 · 故障协同",
    "群答疑 · 营销话术",
    "数据质量 · 经营分析",
    "HR 知识助手 · 主需求 8",
    "创新试点 · 场景验证",
]
agent_names = ["小政", "小网", "小客", "小数", "小知", "小创"]
zone_colors = ["#4FA8C8", "#E6A15A", "#C978A7", "#4DAE9A", "#668FD1", "#9A79C4"]
zone_materials = [material("工区强调色 %02d" % (i+1), color, .28, .28, color, .28) for i, color in enumerate(zone_colors)]
robot_shells = [
    material("机器人外壳 · 云白", "#E5F0F3", .28, .23),
    material("机器人外壳 · 雾青", "#DCECED", .3, .23),
    material("机器人外壳 · 藕灰", "#E8E2ED", .26, .25),
    material("机器人外壳 · 冰蓝", "#DDEAF2", .32, .22),
    material("机器人外壳 · 银绿", "#E3E9DF", .25, .26),
    material("机器人外壳 · 香槟", "#F0E3D4", .24, .26),
]
robot_dark = material("机器人深色关节", "#536A79", .68, .28)
robot_trim = material("机器人装饰钛银", "#B8C9D0", .74, .22)

def soften(obj, bevel=0.0, segments=3, weighted=True):
    if bevel > 0:
        mod = obj.modifiers.new("精密圆角", "BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.profile = .5
    if weighted and obj.type == "MESH":
        try:
            obj.modifiers.new("加权法线", "WEIGHTED_NORMAL")
        except Exception:
            pass
    return obj

def cube(name, location, dimensions, mat=None, bevel=0.0, collection=COL_STAGE, parent=None, rotation=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0,0,0))
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    move_to_collection(obj, collection)
    if parent:
        obj.parent = parent
        obj.location = location
    else:
        obj.location = location
    obj.rotation_euler = rotation
    if mat:
        obj.data.materials.append(mat)
    soften(obj, bevel)
    return obj

def sphere(name, location, dimensions, mat=None, collection=COL_STAGE, parent=None, segments=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, location=(0,0,0))
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    move_to_collection(obj, collection)
    if parent:
        obj.parent = parent
        obj.location = location
    else:
        obj.location = location
    if mat:
        obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

def cylinder(name, location, radius, depth, mat=None, collection=COL_STAGE, parent=None, vertices=40, rotation=(0,0,0), bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=(0,0,0))
    obj = bpy.context.object
    obj.name = name
    move_to_collection(obj, collection)
    if parent:
        obj.parent = parent
        obj.location = location
    else:
        obj.location = location
    obj.rotation_euler = rotation
    if mat:
        obj.data.materials.append(mat)
    soften(obj, bevel)
    return obj

def segment(name, a, b, radius, mat, collection=COL_AGENTS, parent=None):
    start, end = Vector(a), Vector(b)
    direction = end - start
    length = max(direction.length, .001)
    obj = cylinder(name, (start+end)*.5, radius, length, mat, collection, parent, vertices=20)
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    return obj

def torus(name, location, major, minor, mat, collection=COL_STAGE, rotation=(0,0,0), parent=None):
    bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=12, major_radius=major, minor_radius=minor, location=(0,0,0))
    obj = bpy.context.object
    obj.name = name
    move_to_collection(obj, collection)
    if parent:
        obj.parent = parent
        obj.location = location
    else:
        obj.location = location
    obj.rotation_euler = rotation
    if mat:
        obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

font = None
for font_path in [r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\arial.ttf"]:
    if os.path.exists(font_path):
        try:
            font = bpy.data.fonts.load(font_path, check_existing=True)
            break
        except Exception:
            pass

def text_obj(name, body, location, size, mat, collection, rotation=(0,0,0), align="LEFT"):
    data = bpy.data.curves.new(name, "FONT")
    data.body = body
    data.size = size
    data.align_x = align
    data.extrude = .0015
    data.bevel_depth = .0008
    if font:
        data.font = font
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    if mat:
        data.materials.append(mat)
    return obj

def line_x(name, x1, x2, y, z, width, height, mat, collection):
    return cube(name, ((x1+x2)*.5, y, z), (abs(x2-x1), width, height), mat, min(width,height)*.35, collection)

def line_y(name, x, y1, y2, z, width, height, mat, collection):
    return cube(name, (x, (y1+y2)*.5, z), (width, abs(y2-y1), height), mat, min(width,height)*.35, collection)

# Circular tiered work island with metal edge, glassy guide rings and a fine floor grid.
cylinder("悬浮平台 · 底座", (0,0,-.44), 12.65, .66, M["silver"], COL_STAGE, vertices=128, bevel=.12)
cylinder("平台 · 青蓝装饰腰线", (0,0,-.10), 12.5, .15, M["cyan"], COL_STAGE, vertices=128, bevel=.035)
cylinder("平台 · 上层铝合金环", (0,0,-.015), 12.25, .16, M["porcelain"], COL_STAGE, vertices=128, bevel=.055)
cylinder("平台 · 雾面地坪", (0,0,.075), 12.0, .08, M["floor"], COL_STAGE, vertices=128, bevel=.025)
torus("平台外沿 · 青色导光环", (0,0,.13), 11.92, .045, M["cyan"], COL_STAGE)
torus("平台外沿 · 银色压边", (0,0,-.13), 12.47, .028, M["white"], COL_STAGE)
torus("平台内环 · 细刻度", (0,0,.12), 10.85, .018, M["silver"], COL_STAGE)
for radius in (11.4, 10.1):
    torus("平台环形网格 %.1f" % radius, (0,0,.121), radius, .009, M["city"], COL_STAGE)
R = 10.55
for y in range(-10, 11, 2):
    half = math.sqrt(max(.0, R*R-y*y))
    line_x("地坪网格 · 横", -half, half, y, .122, .012, .008, M["city"], COL_STAGE)
for x in range(-10, 11, 2):
    half = math.sqrt(max(.0, R*R-x*x))
    line_y("地坪网格 · 纵", x, -half, half, .122, .012, .008, M["city"], COL_STAGE)

# A calm distant skyline behind the platform, with small planted trees.
buildings = [
    (-15.0,13.8,2.3,5.2,1.7),(-11.7,15.2,2.2,3.7,1.5),(-8.2,14.4,2.8,6.2,1.8),
    (-4.2,16.0,2.3,4.4,1.7),(0.0,16.8,3.0,6.8,2.0),(4.2,15.4,2.4,4.8,1.6),
    (8.2,14.3,2.9,5.8,1.8),(12.0,15.5,2.3,4.1,1.6),(15.5,13.9,2.6,5.1,1.8),
]
for i, (x,y,w,h,d) in enumerate(buildings):
    shell = M["city"] if i%2 == 0 else M["city_alt"]
    cube("远景楼宇 %02d" % (i+1), (x,y,h*.5-.05), (w,d,h), shell, .1, COL_CITY)
    cube("楼宇檐线 %02d" % (i+1), (x,y-d*.5-.012,h-.15), (w*.82,.035,.075), M["silver"], .018, COL_CITY)
    for row in range(max(2, int(h//1.35))):
        cube("楼宇窗带 %02d-%02d" % (i+1,row), (x,y-d*.5-.025,.65+row*1.0), (w*.62,.018,.055), M["cyan"], .012, COL_CITY)
for i in range(8):
    x = -15.0 + i*4.25
    y = 11.65 + (i%2)*.28
    cylinder("景观树 · 树干 %02d" % i, (x,y,.66), .11, 1.18, M["wood"], COL_CITY, vertices=16)
    sphere("景观树 · 冠层 %02d" % i, (x,y,1.20), (1.05,.82,1.05), M["leaf"], COL_CITY)
    sphere("景观树 · 嫩叶 %02d" % i, (x-.26,y-.08,1.49), (.68,.58,.68), M["leaf_light"], COL_CITY, segments=16, rings=12)

# Six open business pods, arranged two by three around an accessible central aisle.
zone_x = [-6.15, 0.0, 6.15]
zone_y = [-3.65, 3.65]
zone_centers = [(zone_x[c], zone_y[r]) for r in range(2) for c in range(3)]
front_names = ["01", "02", "03", "04", "05", "06"]
desk_positions = {}
for idx, (cx,cy) in enumerate(zone_centers):
    accent = zone_materials[idx]
    cube("工区 %s · 隔振底座" % front_names[idx], (cx,cy,.19), (5.66,4.62,.16), M["silver"], .20, COL_ZONES)
    cube("工区 %s · 陶瓷地坪" % front_names[idx], (cx,cy,.285), (5.50,4.46,.06), M["floor_alt"], .16, COL_ZONES)
    outer_y = cy + (2.12 if cy < 0 else -2.12)
    inner_y = cy + (2.12 if cy < 0 else -2.12)
    cube("工区 %s · 外沿导光条" % front_names[idx], (cx,outer_y,.327), (5.02,.055,.025), accent, .018, COL_ZONES)
    cube("工区 %s · 靠通道标线" % front_names[idx], (cx,inner_y,.329), (2.75,.035,.025), accent, .012, COL_ZONES)
    for side in (-1,1):
        cube("工区 %s · 侧边金属嵌条" % front_names[idx], (cx+side*2.67,cy,.322), (.035,3.86,.02), M["silver"], .01, COL_ZONES)
    label_y = cy - 1.88
    text_obj("工区编号 %s" % front_names[idx], front_names[idx], (cx-2.32,label_y,.329), .23, accent, COL_ZONES)
    text_obj("工区名称 %s" % front_names[idx], zone_names[idx], (cx-1.75,label_y,.329), .27, M["navy"], COL_ZONES)
    text_obj("工区说明 %s" % front_names[idx], zone_subtitles[idx], (cx-1.74,label_y-.30,.329), .13, M["steel"], COL_ZONES)

    positions = []
    for row, yoff in enumerate((-.91,.69)):
        for col, xoff in enumerate((-1.15,1.15)):
            dx, dy = cx+xoff, cy+yoff
            positions.append((dx,dy))
            # Desk, chamfered supports, monitor, glass, keyboard and tactile work tools.
            cube("工位桌面 %s-%d%d" % (front_names[idx],row,col), (dx,dy,.86), (1.62,.88,.13), M["wood"], .085, COL_ZONES)
            for sx in (-.68,.68):
                for sy in (-.33,.33):
                    cube("桌腿 %s-%d%d" % (front_names[idx],row,col), (dx+sx,dy+sy,.60), (.075,.075,.48), M["silver"], .025, COL_ZONES)
            cube("显示器外壳 %s-%d%d" % (front_names[idx],row,col), (dx,dy-.27,1.25), (.72,.10,.55), M["steel"], .065, COL_ZONES)
            cube("显示器屏幕 %s-%d%d" % (front_names[idx],row,col), (dx,dy-.328,1.26), (.61,.018,.42), M["screen"], .026, COL_ZONES)
            cube("屏幕状态线 %s-%d%d" % (front_names[idx],row,col), (dx-.17,dy-.341,1.38), (.22,.009,.025), accent, .008, COL_ZONES)
            cube("键盘 %s-%d%d" % (front_names[idx],row,col), (dx,dy-.42,.947), (.54,.22,.035), M["silver"], .025, COL_ZONES)
            for k in range(4):
                cube("键帽 %s-%d%d-%d" % (front_names[idx],row,col,k), (dx-.18+k*.12,dy-.43,.969), (.055,.035,.012), M["white"], .006, COL_ZONES)
            cylinder("陶瓷杯 %s-%d%d" % (front_names[idx],row,col), (dx+.57,dy+.16,.99), .075,.14,M["white"],COL_ZONES,vertices=24,bevel=.012)
            cylinder("咖啡液 %s-%d%d" % (front_names[idx],row,col), (dx+.57,dy+.16,1.064), .052,.008,M["wood"],COL_ZONES,vertices=24)
            cube("座椅坐垫 %s-%d%d" % (front_names[idx],row,col), (dx,dy+.80,.57), (.68,.62,.16), M["steel"], .09, COL_ZONES)
            cube("座椅靠背 %s-%d%d" % (front_names[idx],row,col), (dx,dy+1.08,.88), (.68,.16,.63), M["silver"], .075, COL_ZONES)
            cylinder("座椅立柱 %s-%d%d" % (front_names[idx],row,col), (dx,dy+.82,.39), .075,.28,M["steel"],COL_ZONES,vertices=20)
    desk_positions[idx] = positions

    # Distinct physical equipment gives each unit an immediately recognizable role.
    if idx == 0:
        x,y = cx-2.28,cy+.82
        cube("政企服务 · 信息受理终端", (x,y,.93), (.72,.48,.12), M["silver"], .08, COL_ZONES, rotation=(0,0,math.radians(-10)))
        cube("政企服务 · 终端屏幕", (x,y-.16,1.22), (.58,.055,.40), M["screen"], .05, COL_ZONES, rotation=(math.radians(-9),0,math.radians(-10)))
        cylinder("政企服务 · 网络拓扑灯", (x+.40,y+.22,1.05), .055,.12,accent,COL_ZONES,vertices=24)
    elif idx == 1:
        for rack in range(2):
            x,y = cx+2.10+rack*.42,cy+.73
            cube("网络运维 · 服务器机柜 %d" % rack, (x,y,1.03), (.36,.62,1.38), M["steel"], .06, COL_ZONES)
            cube("网络运维 · 机柜面板 %d" % rack, (x,y-.323,1.05), (.29,.025,1.15), M["navy"], .025, COL_ZONES)
            for row in range(5):
                cube("网络运维 · 端口排 %d-%d" % (rack,row), (x,y-.342,.62+row*.18), (.20,.012,.025), M["silver"], .008, COL_ZONES)
                sphere("网络运维 · 状态灯 %d-%d" % (rack,row), (x-.11,y-.36,.62+row*.18), (.045,.025,.045), M["led"], COL_ZONES, segments=12,rings=8)
    elif idx == 2:
        x,y=cx-2.20,cy+.83
        cylinder("客服营销 · 话术转盘底座", (x,y,.54), .35,.12,M["silver"],COL_ZONES,vertices=48,bevel=.025)
        cylinder("客服营销 · 话术转盘", (x,y,.63), .29,.07,accent,COL_ZONES,vertices=48,bevel=.02)
        for i in range(6):
            angle=i*math.tau/6
            sphere("客服营销 · 语气节点 %d"%i,(x+math.cos(angle)*.21,y+math.sin(angle)*.21,.69),(.075,.075,.04),M["white"],COL_ZONES,segments=12,rings=8)
        cube("客服营销 · 耳麦底座", (x+.46,y+.18,.53), (.27,.20,.09), M["navy"], .045, COL_ZONES)
        torus("客服营销 · 耳麦弧", (x+.46,y+.18,.84), .18,.035,accent,COL_ZONES,rotation=(math.radians(90),0,0))
    elif idx == 3:
        x,y=cx-2.23,cy+.81
        cube("数据分析 · 立式数据屏", (x,y,1.02), (.10,.88,1.32), M["navy"], .055, COL_ZONES)
        for i,h in enumerate((.34,.62,.47,.86,.70)):
            cube("数据分析 · 柱状图 %d"%i,(x+.075,y-.31+i*.14,.55+h*.5),(.035,.075,h),zone_materials[(i+idx)%6],.015,COL_ZONES)
        torus("数据分析 · 环形指标", (x+.09,y+.20,1.24), .20,.035, M["cyan"], COL_ZONES,rotation=(0,math.radians(90),0))
    elif idx == 4:
        x,y=cx+2.10,cy+.86
        cube("HR知识助手 · 制度资料架", (x,y,1.00), (.58,.32,1.20), M["wood"], .055, COL_ZONES)
        for shelf in range(3):
            cube("HR知识助手 · 书架隔板 %d"%shelf,(x,y-.02,.62+shelf*.34),(.56,.36,.045),M["gold"],.015,COL_ZONES)
        book_mats=[zone_materials[idx],M["cyan"],M["amber"],M["leaf"],M["blue"]]
        for book in range(7):
            bx=x-.22+(book%4)*.13
            bz=.77+(book//4)*.34
            cube("HR知识助手 · 制度档案 %d"%book,(bx,y-.065,bz),(.09,.21,.23),book_mats[book%len(book_mats)],.018,COL_ZONES,rotation=(0,0,math.radians((book%3-1)*3)))
        cube("HR知识助手 · 主需求 8 标牌",(x,y-.195,1.35),(.46,.035,.18),M["navy"],.035,COL_ZONES)
        text_obj("HR知识助手 · 主需求 8", "主需求 8", (x-.20,y-.218,1.31), .095, M["white"], COL_ZONES, rotation=(math.radians(90),0,0))
    else:
        x,y=cx+2.10,cy+.82
        cylinder("开放创新 · 创意台底柱",(x,y,.63),.07,.62,M["silver"],COL_ZONES,vertices=24)
        sphere("开放创新 · 蓝色原型球",(x-.20,y-.12,1.10),(.26,.26,.26),M["cyan"],COL_ZONES)
        sphere("开放创新 · 琥珀原型球",(x+.20,y+.02,.99),(.20,.20,.20),M["amber"],COL_ZONES)
        sphere("开放创新 · 绿色情景球",(x+.08,y+.23,1.22),(.16,.16,.16),M["leaf"],COL_ZONES)
        segment("开放创新 · 原型连接 A",(x-.20,y-.12,1.10),(x+.08,y+.23,1.22),.025,M["gold"],COL_ZONES)
        segment("开放创新 · 原型连接 B",(x+.20,y+.02,.99),(x+.08,y+.23,1.22),.023,M["blue"],COL_ZONES)

# Paired illuminated routes bring each zone into the shared Agent coordination hub.
line_x("主干线 · 青", -8.7,8.7,0.03,.157,.045,.026,M["cyan"],COL_STAGE)
line_x("主干线 · 蓝", -8.7,8.7,-.12,.158,.028,.022,M["blue"],COL_STAGE)
meeting_xs = [-3.9,-2.35,-.78,.78,2.35,3.9]
for idx,(cx,cy) in enumerate(zone_centers):
    entry_y = cy + (2.24 if cy < 0 else -2.24)
    route_x = cx*.70
    line_y("分支光纤 · %02d"%idx,route_x,min(0,entry_y),max(0,entry_y),.164,.036,.024,zone_materials[idx],COL_STAGE)
    line_x("工区接入线 · %02d"%idx,min(route_x,cx),max(route_x,cx),entry_y,.165,.035,.023,zone_materials[idx],COL_STAGE)
    sphere("Agent接口节点 · %02d"%idx,(route_x,entry_y,.188),(.16,.16,.07),M["white"],COL_STAGE,segments=20,rings=12)
    torus("Agent接口光环 · %02d"%idx,(route_x,entry_y,.22),.14,.018,zone_materials[idx],COL_STAGE)

# Central operations desk, status pylons and a high-contrast live dashboard.
cube("中央调度台 · 底座",(0,-.43,.42),(4.85,1.42,.27),M["silver"],.16,COL_HQ)
cube("中央调度台 · 台面",(0,-.43,.59),(4.62,1.29,.12),M["white"],.075,COL_HQ)
for x in (-2.0,2.0):
    cube("中央调度台 · 支撑柱",(x,-.43,1.13),(.18,.22,.98),M["steel"],.055,COL_HQ)
cube("中央调度屏 · 外框",(0,-.48,2.74),(5.65,.24,2.60),M["silver"],.13,COL_HQ)
cube("中央调度屏 · 内框",(0,-.62,2.74),(5.35,.08,2.34),M["navy"],.09,COL_HQ)
cube("中央调度屏 · 显示玻璃",(0,-.668,2.74),(5.12,.018,2.13),M["screen"],.06,COL_HQ)
text_obj("调度屏标题","天枢 · 六区实时协作",(-2.31,-.686,3.60),.25,M["white"],COL_HQ,rotation=(math.radians(90),0,0))
text_obj("调度屏副标题","AGENT HQ  /  UNICOM SERVICE OPERATIONS",(-2.29,-.686,3.34),.115,M["cyan"],COL_HQ,rotation=(math.radians(90),0,0))
cube("屏幕分隔线",(0,-.686,3.20),(4.68,.012,.018),M["cyan"],.007,COL_HQ)
text_obj("屏幕指标 · HR","HR知识命中率",(-2.20,-.688,2.97),.13,M["white"],COL_HQ,rotation=(math.radians(90),0,0))
text_obj("屏幕指标 · HR数值","94%",(-2.20,-.689,2.62),.28,M["screen_cyan"],COL_HQ,rotation=(math.radians(90),0,0))
text_obj("屏幕指标 · Agent","并行 Agent",(-2.20,-.688,2.39),.12,M["white"],COL_HQ,rotation=(math.radians(90),0,0))
text_obj("屏幕指标 · Agent数值","24 在线",(-2.20,-.689,2.16),.15,M["screen_cyan"],COL_HQ,rotation=(math.radians(90),0,0))
for i,h in enumerate((.28,.43,.58,.39,.72,.88,.65,.95)):
    x=-.70+i*.235
    cube("调度屏 · 任务趋势柱 %02d"%i,(x,-.693,2.33+h*.5),(.12,.026,h),zone_materials[i%6],.025,COL_HQ)
cube("调度屏 · 趋势基线",(.13,-.694,2.31),(2.12,.025,.035),M["silver"],.01,COL_HQ)
torus("调度屏 · 达成率环",(1.12,-.697,2.83),.35,.038,M["screen_cyan"],COL_HQ,rotation=(math.radians(90),0,0))
text_obj("调度屏 · 达成率","86%",(.78,-.704,2.77),.16,M["white"],COL_HQ,rotation=(math.radians(90),0,0))
for i, idx in enumerate(range(6)):
    y=3.08-i*.18
    sphere("调度屏 · 工区状态灯 %02d"%idx,(2.00,-.695,y),(.07,.025,.07),zone_materials[idx],COL_HQ,segments=12,rings=8)
    cube("调度屏 · 工区状态条 %02d"%idx,(2.65,-.694,y),(1.00,.025,.045),M["silver"],.018,COL_HQ)
    cube("调度屏 · 工区进度 %02d"%idx,(2.20,-.711,y),(.48,.025,.047),zone_materials[idx],.018,COL_HQ)
text_obj("调度屏 · 工区数量","6 个业务工区", (1.82,-.704,3.58),.13,M["white"],COL_HQ,rotation=(math.radians(90),0,0))
for x in (-1.78,-.60,.60,1.78):
    cylinder("调度台 · 触控旋钮",(x,-.26,.70),.09,.045,M["gold"],COL_HQ,vertices=32)

def robot_root(name, location, zone_index, role):
    root = bpy.data.objects.new(name, None)
    COL_AGENTS.objects.link(root)
    root.empty_display_type = "CIRCLE"
    root.empty_display_size = .32
    root.location = (location[0], location[1], .30)
    root["business_zone"] = zone_names[zone_index]
    root["agent_role"] = role
    root["is_independent_sub_agent"] = True
    return root

def robot(zone_index, seat_index, location, standing=False):
    zone = front_names[zone_index]
    lead = seat_index == 0
    label = agent_names[zone_index] if lead else "协同 %d-%d"%(zone_index+1,seat_index+1)
    root = robot_root("Agent %s · %s%s"%(zone,label," · 主 Agent" if lead else " · 子 Agent"),location,zone_index,"主 Agent" if lead else "子 Agent")
    shell = robot_shells[zone_index]
    accent = zone_materials[zone_index]
    style = (zone_index*2 + seat_index) % 6
    torso_z = 1.10 if standing else 1.02
    head_z = 1.72 if standing else 1.61
    hip_z = .79 if standing else .72
    # Foot pads and either a standing gait rig or a seated, forward-reaching pose.
    for side in (-1,1):
        if standing:
            hip=(side*.15,0,hip_z)
            leg_pivot=bpy.data.objects.new("步态关节",None); COL_AGENTS.objects.link(leg_pivot); leg_pivot.parent=root; leg_pivot.location=hip; leg_pivot.empty_display_size=.06
            segment("小腿甲片", (0,0,0),(0,0,-.30),.075,shell,COL_AGENTS,leg_pivot)
            sphere("膝部轴承",(0,0,-.30),(.19,.18,.18),accent,COL_AGENTS,leg_pivot,segments=16,rings=12)
            lower=bpy.data.objects.new("踝关节",None); COL_AGENTS.objects.link(lower); lower.parent=leg_pivot; lower.location=(0,0,-.30); lower.empty_display_size=.04
            segment("胫骨",(0,0,0),(0,0,-.24),.060,robot_dark,COL_AGENTS,lower)
            cube("脚掌",(0,-.12,-.28),(.24,.38,.12),robot_dark,.045,COL_AGENTS,lower)
            if lead:
                root["gait_pivot_%s"%side]=leg_pivot.name
        else:
            hip=(side*.15,0,hip_z)
            segment("大腿护甲",(side*.15,0,.74),(side*.15,-.34,.54),.085,shell,COL_AGENTS,root)
            sphere("膝关节",(side*.15,-.34,.54),(.18,.17,.17),accent,COL_AGENTS,root,segments=16,rings=12)
            segment("小腿护甲",(side*.15,-.34,.54),(side*.15,-.35,.32),.060,robot_dark,COL_AGENTS,root)
            cube("脚掌",(side*.15,-.47,.33),(.24,.36,.12),robot_dark,.045,COL_AGENTS,root)
    # Body shell, waist ring, chest display and exposed metal joints.
    sphere("髋部",(0,0,.76 if standing else .70),(.48,.36,.28),robot_dark,COL_AGENTS,root,segments=20,rings=12)
    cube("躯干陶瓷壳",(0,-.015,torso_z),(.52,.38,.62 if standing else .56),shell,.14,COL_AGENTS,root)
    cube("胸前钛银饰条",(0,-.215,torso_z+.04),(.38,.045,.12),robot_trim,.035,COL_AGENTS,root)
    cube("工区胸牌",(0,-.245,torso_z-.13),(.20,.025,.09),accent,.025,COL_AGENTS,root)
    sphere("胸牌指示灯",(0,-.266,torso_z-.13),(.055,.025,.055),M["led"],COL_AGENTS,root,segments=12,rings=8)
    # Distinct silhouettes: rounded, squared, cylindrical, tall, compact and sensor-eared.
    dims=[(.40,.35,.36),(.42,.34,.34),(.36,.34,.42),(.31,.33,.46),(.34,.34,.36),(.43,.34,.32)][style]
    if style in (0,2,5):
        sphere("头盔造型 %d"%style,(0,0,head_z),dims,shell,COL_AGENTS,root,segments=24,rings=16)
    elif style == 3:
        cylinder("头盔造型 %d"%style,(0,0,head_z),.19,.43,shell,COL_AGENTS,root,vertices=32,bevel=.055)
    else:
        cube("头盔造型 %d"%style,(0,0,head_z),dims,shell,.12,COL_AGENTS,root)
    cube("面罩玻璃",(0,-.178,head_z-.015),(.30,.055,.15),M["visor"],.065,COL_AGENTS,root)
    cube("面罩光带",(0,-.211,head_z-.015),(.21,.018,.027),accent,.012,COL_AGENTS,root)
    for side in (-1,1):
        sphere("面罩像素",(side*.085,-.224,head_z-.014),(.045,.018,.045),M["led"],COL_AGENTS,root,segments=12,rings=8)
    if style in (0,3):
        for side in (-1,1):
            cylinder("侧置音频传感器",(side*.25,0,head_z),.09,.10,accent,COL_AGENTS,root,vertices=20,rotation=(0,math.radians(90),0),bevel=.015)
    elif style == 1:
        for side in (-1,1):
            cube("耳罩",(side*.25,0,head_z),(.12,.24,.21),robot_trim,.06,COL_AGENTS,root)
    if style in (0,2,4):
        cylinder("顶部感知天线",(0,0,head_z+.24),.025,.18,accent,COL_AGENTS,root,vertices=16)
        sphere("天线信标",(0,0,head_z+.34),(.095,.095,.095),M["led"],COL_AGENTS,root,segments=12,rings=8)
    # Tool arms with visible ball joints; no head bobbing or head animation.
    shoulder_z = 1.34 if standing else 1.22
    elbow_z = 1.10 if standing else .98
    wrist_z = 1.01 if standing else .91
    for side in (-1,1):
        sphere("肩部关节",(side*.31,-.02,shoulder_z),(.20,.20,.20),robot_trim,COL_AGENTS,root,segments=16,rings=12)
        segment("上臂陶瓷甲",(side*.31,-.02,shoulder_z),(side*.43,-.19,elbow_z),.085,shell,COL_AGENTS,root)
        sphere("肘部轴承",(side*.43,-.19,elbow_z),(.14,.14,.14),accent,COL_AGENTS,root,segments=16,rings=12)
        segment("前臂陶瓷甲",(side*.43,-.19,elbow_z),(side*.41,-.39,wrist_z),.068,shell,COL_AGENTS,root)
        cube("触控手掌",(side*.41,-.44,wrist_z),(.16,.20,.10),robot_dark,.035,COL_AGENTS,root)
    return root

lead_roots = []
for idx,(cx,cy) in enumerate(zone_centers):
    positions = desk_positions[idx]
    # Four robots per unit: one independent lead and three agents seated at their own desks.
    for seat_idx,(desk_x,desk_y) in enumerate(positions):
        seat_y = desk_y + .80
        root = robot(idx,seat_idx,(desk_x,seat_y),standing=(seat_idx==0))
        if seat_idx == 0:
            lead_roots.append((idx,root,(desk_x,seat_y)))

# Staggered dispatch animation: each lead walks to the visible side of the hub and returns.
meeting_xs = [-3.85,-2.30,-.76,.76,2.30,3.85]
for idx,root,start in lead_roots:
    sx,sy = start
    target=(meeting_xs[idx],-2.22)
    if idx < 3:
        route=[(sx,-2.20),(target[0],target[1])]
    else:
        bypass_x = -4.25 if sx < 0 else 4.25
        route=[(sx,1.70),(bypass_x,1.70),(bypass_x,-2.22),(target[0],target[1])]
    zone_offset=idx*13
    for cycle in range(2):
        base=1+zone_offset+cycle*160
        keys=[(base,start),(base+18,start)]
        travel_frames=list(range(base+30,base+31+len(route)*8,8))
        for j,point in enumerate(route):
            keys.append((travel_frames[j],point))
        meet_frame=travel_frames[-1]
        keys.extend([(meet_frame+18,target),(meet_frame+28,target)])
        return_points=list(reversed(route))
        return_start=meet_frame+40
        return_frames=list(range(return_start,return_start+len(return_points)*8,8))
        for j,point in enumerate(return_points):
            keys.append((return_frames[j],point))
        keys.extend([(return_start+len(return_points)*8+10,start),(base+159,start)])
        for frame,point in keys:
            if frame > 360:
                continue
            root.location=(point[0],point[1],.30)
            # Face the path of travel; orientation changes are smooth and do not move the head.
            root.rotation_euler[2] = math.pi if frame < meet_frame else 0.0
            root.keyframe_insert(data_path="location",frame=frame,group="Walking route")
            root.keyframe_insert(data_path="rotation_euler",frame=frame,group="Walking route")
        # Alternate the leg pivots while walking. The head remains fixed, and
        # each travel segment starts and ends with both feet planted.
        gait_pivots = {
            side: bpy.data.objects.get(root.get("gait_pivot_%s" % side, ""))
            for side in (-1, 1)
        }
        walk_intervals = [
            (travel_frames[0], travel_frames[-1]),
            (return_frames[0], return_frames[-1]),
        ]
        for walk_start, walk_end in walk_intervals:
            for frame in range(walk_start, walk_end + 1, 4):
                phase = (frame - walk_start) * math.tau / 16
                for side, pivot in gait_pivots.items():
                    if pivot is None or frame > 360:
                        continue
                    pivot.rotation_euler[0] = math.sin(phase + (math.pi if side > 0 else 0)) * .34
                    pivot.keyframe_insert(data_path="rotation_euler", frame=frame, group="Walking gait")
    if root.animation_data and root.animation_data.action:
        for fcurve in getattr(root.animation_data.action,"fcurves",[]):
            for point in fcurve.keyframe_points:
                point.interpolation="LINEAR"
    for side in (-1, 1):
        pivot = bpy.data.objects.get(root.get("gait_pivot_%s" % side, ""))
        if pivot and pivot.animation_data and pivot.animation_data.action:
            for fcurve in getattr(pivot.animation_data.action,"fcurves",[]):
                for point in fcurve.keyframe_points:
                    point.interpolation="LINEAR"

# Low server console, innovation prototype plinths, and small shrubs complete the set dressing.
for x in (-9.8,9.8):
    cube("边缘设备台",(x,0,.40),(1.05,2.35,.48),M["silver"],.14,COL_STAGE)
    cube("边缘设备屏",(x,-1.20,.85),(.82,.08,.58),M["navy"],.07,COL_STAGE)
    for row in range(4):
        sphere("边缘设备状态灯",(x-.28+row*.18,-1.25,.78),(.055,.025,.055),M["cyan"],COL_STAGE,segments=12,rings=8)

# Lighting, world and presentation camera.
world=bpy.data.worlds.new("晴蓝色天光") if not bpy.data.worlds else bpy.data.worlds[0]
scene.world=world
world.use_nodes=True
bg=next(n for n in world.node_tree.nodes if n.type=="BACKGROUND")
bg.inputs["Color"].default_value=(*rgb("#DDECF4"),1.0)
bg.inputs["Strength"].default_value=.38

def area_light(name, location, target, power, color, size):
    data=bpy.data.lights.new(name,"AREA")
    data.energy=power
    data.color=rgb(color)
    data.shape="DISK"
    data.size=size
    obj=bpy.data.objects.new(name,data)
    COL_LIGHTS.objects.link(obj)
    obj.location=location
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
    return obj

area_light("主柔光 · 左前",(-9,-12,20),(0,0,0),1700,"#FFF4E4",11)
area_light("环境补光 · 右侧",(12,-2,15),(0,0,1),1150,"#D8F4FF",10)
area_light("轮廓光 · 城市后方",(-2,13,16),(0,0,1),1450,"#DDF4FF",9)
camera_data=bpy.data.cameras.new("Tianshu Isometric Camera")
camera=bpy.data.objects.new("Tianshu Isometric Camera",camera_data)
COL_LIGHTS.objects.link(camera)
camera.location=(19,-24,24)
target=Vector((0,0,1.3))
camera.rotation_euler=(target-Vector(camera.location)).to_track_quat("-Z","Y").to_euler()
camera_data.type="ORTHO"
camera_data.ortho_scale=30.5
scene.camera=camera

scene.render.engine="BLENDER_EEVEE_NEXT"
scene.render.resolution_x=1600
scene.render.resolution_y=1000
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.film_transparent=False
scene.render.filepath=os.path.join(OUT,"unicom-tianshu-six-zone-preview.png")
scene.render.image_settings.color_mode="RGBA"
scene.render.resolution_percentage=85
scene.render.engine="BLENDER_EEVEE_NEXT"
scene.render.fps=24
scene.frame_start=1
scene.frame_end=360
scene.frame_set(42)
try:
    scene.view_settings.view_transform="AgX"
    scene.view_settings.look="AgX - Medium High Contrast"
except Exception:
    pass
try:
    scene.eevee.use_gtao=True
    scene.eevee.gtao_distance=.85
    scene.eevee.gtao_quality=1.25
except Exception:
    pass
try:
    scene.render.image_settings.color_mode="RGBA"
except Exception:
    pass

# Convert label text to meshes so it remains visible in exported glTF/GLB.
for obj in [o for o in list(scene.objects) if o.type=="FONT"]:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    try:
        bpy.ops.object.convert(target="MESH")
    except Exception:
        pass

blend_path=os.path.join(OUT,"unicom-tianshu-six-zone-agent-hq.blend")
glb_path=os.path.join(OUT,"unicom-tianshu-six-zone-agent-hq.glb")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
export_result="not available"
try:
    if hasattr(bpy.ops.export_scene,"gltf"):
        bpy.ops.export_scene.gltf(filepath=glb_path,export_format="GLB",use_selection=False,export_animations=True,export_cameras=False,export_lights=False,export_apply=True)
        export_result=glb_path
except Exception as exc:
    export_result="GLB export failed: %s"%exc

try:
    bpy.ops.render.render(write_still=True)
except Exception as exc:
    print("Preview render failed:",exc)

print("SCENE_OBJECTS",len(scene.objects))
print("BLEND",blend_path)
print("GLB",export_result)
print("PREVIEW",scene.render.filepath)
print("AGENTS",len(lead_roots)*4)
