---
title: "自然语言指令驱动的视觉目标跟随"
description: "ROS 2 + Gazebo 仿真下的目标跟随原型：用一句中文指令指定颜色和形状，机器人识别目标并自主靠近停车。"
field: ROBOTICS
order: 3
repo_url: https://github.com/Cherish-hs/ros-target-follower
tags: [ROS 2, Gazebo, OpenCV, 机器视觉]
---

## 项目简介

这是一个在 Gazebo 仿真中运行的视觉目标跟随原型：用户输入一句中文指令（例如“跟随绿色小球”），系统解析出**颜色 + 形状**两个条件，由 OpenCV 在相机画面中筛选目标，再把目标位置交给控制器，输出速度指令让 TurtleBot3 自主靠近目标并在合适距离停车。

项目按“用户指令 → 摄像头 → 视觉识别 → 控制决策 → 机器人运动”组织，重点在于把一条自然语言指令落到可执行的闭环控制上。

## 指令格式

内置红、绿、蓝、黄四种颜色与方块、球两类轮廓：

| 指令 | 选择条件 |
| --- | --- |
| `跟随红色方块` | red + box |
| `跟随绿色小球` | green + ball |
| `跟随蓝色方块` | blue + box |
| `跟随黄色小球` | yellow + ball |
| `跟随绿色物体` | green，不限制轮廓 |

窗口还支持快捷键：`F` 跟随红色目标、`S` / 空格停止、`Q` 停止并关闭展示窗口。

## 系统结构

节点之间是发布 / 订阅关系，而不是函数调用：相机和激光持续更新数据，用户指令只改变“当前任务”，控制器用自己的定时器读取最新数据并计算速度。

| 发布方 | 话题 | 接收方 |
| --- | --- | --- |
| 指令终端 / 展示窗口 | `/user_instruction` | 任务解析节点 |
| 任务解析节点 | `/task_mode`（JSON，5 Hz 心跳） | 视觉节点、控制器 |
| Gazebo 相机桥接 | `/camera/image_raw` | 视觉节点 |
| 视觉节点 | `/target_info`（JSON） | 控制器、展示窗口 |
| Gazebo 雷达桥接 | `/scan` | 控制器 |
| 控制器 | `/cmd_vel`（20 Hz） | 差速驱动插件 |

![自然语言目标跟随的数据传输与反馈闭环]({{ '/assets/images/projects/target-follower.png' | relative_url }})

*节点之间通过 DDS 发现与传输，指令只改变任务，相机与雷达持续提供最新数据。*

## 识别与停车逻辑

**视觉识别**：BGR → HSV 转换、四色阈值筛选、形态学去噪，再做轮廓近似与圆度计算——近似圆形判定为球，四到六边的凸轮廓判定为方块。这是受控场景下的二维几何规则，不是三维物体类别识别。

**停车条件**由两个条件中先达到者决定：

- 目标框占画面面积达到 `area_goal`（当前 0.50）→ `REACHED_AREA`
- 前方 ±25° 激光测距小于 `obstacle_distance`（当前 0.40 m）→ `OBSTACLE_STOP`

面积比例不是米制距离，只能说“画面里更近了”，不能换算成“距离目标多少厘米”。该激光读数是前方最近障碍距离，不保证对应目标本体。

## 运行方式

只需要两个终端（ROS 2 Jazzy + TurtleBot3 Gazebo + OpenCV + cv_bridge）：

```bash
# 终端 1：启动仿真
bash run.sh build
bash run.sh gazebo

# 终端 2：启动指令终端
bash run.sh command
```

停车距离在 `visual_follower_demo/config/follower.yaml` 中调整，修改后重启仿真即可，不需要重新编译：

```yaml
area_goal: 0.50          # 目标框占画面面积比例
area_tolerance: 0.01     # 提前停车的容差
obstacle_distance: 0.40  # 激光停车门限（米）
```

切换跟随目标时，如果目标已跑到视野外，可以先复位机器人位置再继续：

```bash
bash run.sh reset
```

## 项目特点与边界

- 结构化拆分：任务解析、视觉识别、决策控制各司其职，便于单独调试
- 把“自然语言 → 视觉条件 → 运动控制”这条链路完整跑通
- 属于**规则原型**：没有 VLA / LLM 推理、YOLO、Nav2、真实相机或深度相机，不支持避障绕行与自主搜索目标

## 查看代码

仓库中的 `docs/` 目录包含逐文件导读、完整数据传输图与详细控制流程图，主要源码为 `core.py`、`agent.py`、`vision.py`、`controller.py`。
