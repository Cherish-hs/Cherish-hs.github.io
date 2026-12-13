---
layout: post
title: "从零编写 Python 机器人 SDK：从功能封装到通信接口设计"
date: 2026-12-13 22:29:19 +0800
categories: [技术]
tags: [Python, SDK, 机器人]
description: "从功能封装到通信接口设计，用 Robot/Client 分层把 HTTP 细节藏起来。"
---

## 💡 一句话总结

> 机器人 SDK 就是给底层的 HTTP 接口套一层“遥控器”：调用者只按 `move()`、`stop()` 这样的按钮，谁去拼 JSON、谁去发请求、谁去处理超时，全由 SDK 内部消化。

## 🎯 为什么需要它？

想象你买了一台扫地机器人，说明书上写着“想让它前进，请自己给主板发一条 HTTP 请求，body 里填 `{"linear": 0.2, "angular": 0.0}`”。这显然不合理——我买的是机器人，不是网络调试工具。

不封装就是这样：每次控制机器人都要重写一遍 `requests.post`、手动拼 JSON、记住 IP 和端口。

```python
import requests

url = "http://192.168.1.100:8000/move"
data = {"linear": 0.2, "angular": 0.0}
response = requests.post(url, json=data)
print(response.json())
```

这段代码能跑，但问题很明显：

| 问题 | 后果 |
|---|---|
| 每次控制都要写 HTTP 请求 | 业务代码里全是通信细节 |
| 每次都要自己组织 JSON | 字段写错、漏字段全靠运行时才发现 |
| 要记住 IP 和接口地址 | 换台机器人就得改一堆文件 |
| 底层协议一变就要改调用方 | 通信和功能耦合在一起 |

**SDK（Software Development Kit）** 就是把这些问题一次性收进库里：对外只暴露“机器人能做什么”，而不是“怎么跟机器人说话”。

## 🔄 核心工作流程

一次 `robot.move(0.2, 0.0)` 的完整链路：

```mermaid
flowchart TD
    A[调用方: robot.move 0.2 0.0] --> B[Robot 功能层: 组织指令字典]
    B --> C[Client 通信层: 拼 URL 发 POST]
    C --> D[机器人服务端 /command]
    D --> E[返回 JSON 结果]
    E --> F[异常检查后回传给调用方]
```

分层关系可以画成一张“洋葱图”：

```mermaid
flowchart TD
    U[外部开发者] --> R[Robot: 功能语义层]
    R --> C[Client: 通信传输层]
    C --> H[HTTP POST 请求]
    H --> S[机器人服务端]
    S --> B[机器人底层系统]
```

关键点：**箭头只往下走**。Robot 知道“移动”是什么意思，Client 只知道“把一坨数据发出去”。谁也不越界。

## 🧩 核心逻辑拆解

### 项目结构

```text
my_robot_sdk/
│
├── demo.py
│
└── my_robot_sdk/
    ├── __init__.py
    ├── robot.py
    └── client.py
```

### 通俗比喻：前台、快递员和仓库

- `__init__.py` 像公司前台：外面的人只认这一个门，不用知道里面哪个部门在哪。
- `Robot` 像业务经理：客户说“把货发到三号仓”，经理负责翻译成内部单据。
- `Client` 像快递员：只负责把单据送到仓库，不关心单据上写的业务含义。

### 技术实现：三个文件各管一件事

**① 入口：`__init__.py`**

```python
from .robot import Robot
```

有了它，外部只需 `from my_robot_sdk import Robot`，而不是 `from my_robot_sdk.robot import Robot`。它决定了这个包对外长什么样。

**② 功能层：`robot.py`**

```python
from .client import Client


class Robot:

    def __init__(self, ip):
        self.client = Client(ip)

    def move(self, linear, angular):
        data = {
            "action": "move",
            "linear": linear,
            "angular": angular
        }
        return self.client.send(data)

    def stop(self):
        data = {
            "action": "stop"
        }
        return self.client.send(data)
```

它只做两件事：持有通信对象、把“语义动作”翻译成“指令字典”。`move()` 对应前进/转向，`stop()` 对应停止——调用者看到的永远是机器人语言，不是协议语言。

**③ 通信层：`client.py`**

```python
import requests


class Client:

    def __init__(self, ip):
        self.base_url = f"http://{ip}:8000"

    def send(self, data):
        url = f"{self.base_url}/command"

        response = requests.post(
            url,
            json=data,
            timeout=5
        )

        response.raise_for_status()

        return response.json()
```

它负责保存地址、拼路径、把字典序列化成 JSON、发请求、检查状态码、解析返回。注意 `timeout=5` 和 `raise_for_status()`：前者防卡死，后者让 4xx/5xx 变成异常而不是“看起来成功”。

### 为什么要多封装一层：别把 `send` 暴露出去

最初可能会这样写：

```python
robot.client.send({
    "action": "move",
    "linear": 0.2,
    "angular": 0.0
})
```

这等于把“指令名怎么写、参数叫什么、JSON 长什么样”又还给了调用者，SDK 只封装了一半。真正的目标是：

```python
from my_robot_sdk import Robot

robot = Robot("192.168.1.100")
robot.move(0.2, 0.0)
robot.stop()
```

协议细节变化时（比如从 HTTP 换成 WebSocket），只改 `Client`，`Robot` 的签名不动，调用方一行都不用改。

### 没有真机怎么测：用 Flask 搭个假服务端

```python
from flask import Flask, request, jsonify

app = Flask(__name__)


@app.route("/command", methods=["POST"])
def command():

    data = request.get_json()

    print("收到机器人指令：", data)

    return jsonify({
        "success": True,
        "message": "指令接收成功"
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)
```

跑起来之后执行 `robot.move(0.2, 0.0)`，服务端终端会打印收到的 JSON。能验证的链路是：对象创建 → 指令组织 → HTTP 发送 → 服务端接收 → 返回解析。**不能**验证的，是机器人真的动没动。

### 涉及的知识点

| 技术 | 在 SDK 中的作用 |
|---|---|
| Python 类与对象 | 封装机器人功能 |
| 模块与包 | 组织 SDK 项目结构 |
| `__init__.py` | 统一对外导入接口 |
| 面向对象编程 | 实现功能封装和职责分离 |
| requests | 实现 HTTP 客户端通信 |
| JSON | 组织机器人控制指令 |
| Flask | 模拟机器人 HTTP 服务端 |
| 异常处理 | 处理请求失败和通信错误 |
| pyproject.toml | 后续用于 SDK 打包和安装 |

## ⚠️ 常见坑点与注意事项

| 现象 | 原因 | 怎么绕开 |
|---|---|---|
| 服务端返回 200，机器人没动 | HTTP 成功只代表请求送达，不代表底层执行成功 | 另做状态查询接口，或让服务端返回执行结果字段 |
| 程序偶尔卡死几分钟 | `requests.post` 没设 `timeout` | 显式传 `timeout=5`，并按业务调大 |
| 4xx/5xx 被当成正常返回 | 没调 `raise_for_status()` | 拿到响应先查状态码，再 `json()` |
| 换台机器人要改多处代码 | IP、端口散落在各处 | 统一收进 `Client.__init__`，或读配置文件 |
| 调用方还在手拼 JSON | 把 `client.send` 直接暴露出去 | 对外只给 `move()`/`stop()` 这类语义方法 |
| 通信方式一换就要改调用方 | Robot 和通信强耦合 | 保持 Robot 接口稳定，只替换 Client 实现 |
| 以为模拟服务端跑通就等于完成 | 只验证了链路，没验证运动控制 | 用真机或仿真做闭环验证 |

## 📝 总结

- 写 SDK 的核心是**分职责**：Robot 决定“做什么”，Client 负责“怎么送达”，`__init__.py` 决定“对外长什么样”。
- 封装到位的标志是调用方能写出 `robot.move(0.2, 0.0)`，而不需要知道任何 JSON 字段和 URL。
- 下一步可以在这个骨架上加状态查询、异常封装、WebSocket 通道和 `pyproject.toml` 打包，让它从示例长成真正能装能用的工具包。
