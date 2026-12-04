---
title: "飞鸟检测（YOLOv8）"
description: "基于 YOLOv8n 微调的单类别目标检测：用 80 张标注图训练出 mAP50 0.935 的模型，可识别图片、视频与摄像头画面中的飞鸟。"
field: COMPUTER VISION
order: 4
repo_url: https://github.com/Cherish-hs/bird-detection-yolov8
tags: [YOLOv8, Python, 深度学习, 目标检测]
---

## 项目简介

这是一个基于 YOLOv8n 微调的单类别目标检测项目，只识别一个类别：飞鸟。完整走通了从数据标注、数据集划分、模型训练到推理与指标评估的流程，训练好的权重也一并放在仓库里，克隆后无需训练即可直接预测。

## 训练结果

| 指标 | 值 |
| --- | --- |
| mAP50 | 0.935 |
| mAP50-95 | 0.573 |
| Precision | 0.935 |
| Recall | 0.911 |

- 数据集：80 张标注图，按 8:2 划分为 64 张训练集、16 张验证集
- 训练配置：SGD 优化器，lr0=0.001，冻结前 10 层，patience=20 早停
- 最佳轮次：第 4 轮（共训练 24 轮，累计约 200 秒，CPU 环境）

样本量很小，所以这两组数字更多说明“在这个小数据集上能收敛”，并不代表模型在真实野外场景下的泛化能力。

## 数据处理流程

标注使用 Label Studio 导出，再由 `split_dataset.py` 自动划分为 train / val。标注格式为 YOLO 标准格式，每张图对应一个同名 txt 文件：

```text
class_id x_center y_center width height
```

坐标全部是 0~1 的归一化值，`class_id` 恒为 0（bird）。`data.yaml` 中的路径相对于该文件所在目录，因此项目放在任何位置都能运行。

## 快速使用

仓库已包含训练好的权重 `runs/bird_v2/weights/best.pt`，克隆后可以直接推理：

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 用验证集图片预测
yolo predict model=runs/bird_v2/weights/best.pt \
  source=datasets/bird/images/val conf=0.25 save=True

# 用自己的图片或整个文件夹
python test.py your_image.jpg
python test.py your_folder/

# 摄像头实时检测（source=0 表示 /dev/video0）
yolo predict model=runs/bird_v2/weights/best.pt source=0 show=True
```

评估指标与重新训练：

```bash
python test.py --mode val   # 打印 mAP、Precision、Recall
python train.py             # 重新训练，产物在 runs/bird_v2/
```

## 遇到的问题

**训练时下载 `yolov8n.pt` 失败**：国内网络访问 GitHub 受限，可以手动下载预训练权重后放到项目根目录。

**同一只鸟被检出多个框**：降低 NMS 的 IoU 阈值，例如 `iou=0.4`。

**CPU 环境推理卡顿**：把输入尺寸降到 `imgsz=320`。

## 目录结构

```text
.
├── data.yaml                 # 数据集配置
├── train.py                  # 训练脚本
├── test.py                   # 评估指标 / 推理可视化
├── split_dataset.py          # 把 Label Studio 导出目录划分为 train/val
├── datasets/bird/            # 已划分好的数据集
└── runs/bird_v2/weights/     # 训练好的模型 best.pt
```
