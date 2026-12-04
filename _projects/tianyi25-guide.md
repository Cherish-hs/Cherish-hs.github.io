---
title: "展厅导览机器人语音交互"
description: "基于 ROS 2 Jazzy 的展厅导览机器人：听懂访客说话、带访客前往展厅点位，到点询问后自动返回待命点。"
field: ROBOTICS
order: 2
cover: /assets/images/projects/tianyi-cover.jpg
cover_alt: "导览机器人实机演示画面"
repo_url: https://github.com/Cherish-hs/tianyi25-guide
tags: [ROS 2, Python, faster-whisper, 大模型]
---

## 项目简介

这是一个运行在 Jetson AGX Thor 上的展厅导览机器人语音交互工作空间。它把语音识别、意图理解、底盘导航和语音播报串成一条完整链路：访客说出想去的地方，机器人理解后带路前往，到达点位主动询问是否还有事，访客说“没有了”就返回配置的待命点待命。

整个流程是：

```text
访客说话 → 平台采集音频 → 本地 faster-whisper 转文字
        → 本地规则拆解 + 远程大模型兜底理解
        → 下发导航任务给底盘 → 到点播报并询问 → 无事则回待命点
```

## 设计原则

这个项目最关键的部分不是“能听懂”，而是**怎么让不确定性可控**：

- **硬决策在本地，软决策给模型**：导航判断用代码规则完成，模型只负责处理模糊表达，不参与路径决策。
- **模型输出必须校验**：模型推断出的地点名必须真实存在于当前地图，否则不予执行。
- **模型永远不直接指挥底盘**：模型只输出结构化的意图，由本地代码转换为导航任务。
- **输入串行处理**：语音输入进入独立工作线程串行处理，避免对话识别与导航等待阻塞 ROS 回调。

## 交互流程

| 场景 | 触发 | 行为 |
| --- | --- | --- |
| 明确指令 | “带我去创想谷” | 直接导航 |
| 模糊表达 | “创想谷” | 反问是否需要带路 |
| 确认 / 否认 | “好的” / “不用” | 出发 / 放弃 |
| 间接意图 | “我想练跆拳道” | 由大模型推断地点后反问确认 |
| 到达 | 导航完成 | 播报并询问“现在还有什么事吗” |
| 无事 | “没有了 / 没事了” | 返回待命点，到点再播报 |
| 超时 | 到点后 30 秒无人交互 | 自动返回待命点 |

导航期间会忽略新的语音输入，避免中途改目标；播报结束后保留短暂静默，防止喇叭尾音被误识别成指令。

## 技术组成

| 技术 | 在项目中的作用 |
| --- | --- |
| ROS 2 Jazzy（rclpy） | 节点组织、话题订阅与参数管理 |
| faster-whisper | 本地语音识别（CPU / small / int8），能量 VAD 自动断句 |
| 远程 vLLM（OpenAI 兼容接口） | 模糊表达与闲聊理解 |
| 平台 TTS | 语音播报 |
| robot_controller SDK | 底盘导航与点位调度 |
| OpenCV / NumPy / PyYAML | 音频处理与地点配置 |

语音识别支持**本地**和**平台 AIUI** 两种模式，通过 `enable_mic` 与 `enable_asr` 两个独立开关切换；本地模式不需要唤醒词，播报期间会自动静音麦克风，避免机器人听见自己。

## 运行环境

| 项 | 值 |
| --- | --- |
| 设备 | Jetson AGX Thor Developer Kit |
| 系统 | JetPack 7 / aarch64 |
| ROS | ROS 2 Jazzy（rclpy） |
| 语音识别 | 本地 faster-whisper，可切换平台 AIUI |
| 大模型 | 远程 vLLM（OpenAI 兼容接口） |
| 底盘 | `robot_controller` SDK |

构建与启动：

```bash
source /opt/ros/jazzy/setup.bash
source ~/xos/setup.bash
colcon build --packages-select nav_pkg
source install/setup.bash
ros2 run nav_pkg tour_chat
```

没有麦克风时，可以关掉音频输入，用文本话题直接测试对话与导航：

```bash
ros2 topic pub --once /tour/chat std_msgs/msg/String "{data: '带我去创想谷'}"
```

## Web 工作台

仓库还附带一个 Web 工作台，用于查看机器人运行状态、地图点位与节点信息，并提供确认控制接口，方便在演示现场快速核对机器人当前状态。

## 查看代码

完整代码、参数说明与部署步骤以仓库说明为准：

- 主节点：`src/nav_pkg/nav_pkg/tour_chat.py`
- 语音识别：`mic_asr.py`
- 大模型客户端：`qwen.py`
- 地点配置：`config/places.yaml`

{% comment %} 可选：关联站内相关文章，按标签自动匹配 {% endcomment %}
{% assign rel_posts = site.posts | where_exp: 'post', "post.tags contains 'ROS'" %}
{% for post in rel_posts limit:3 %}
- 延伸阅读：[{{ post.title }}]({{ post.url | relative_url }})
{% endfor %}
