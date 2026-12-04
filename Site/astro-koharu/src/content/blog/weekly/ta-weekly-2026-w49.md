---
title: "TA 技术周报 · 2026-W49：让光照与材质回到可编辑参数"
link: ta-weekly-2026-w49
date: "2026-12-04T09:05:01+08:00"
description: "从可编辑次表面介质、参数化 HDR 光照，到 Shader Model 6.10 与纹理资产调理，本期关注如何把外观从黑盒结果拆回可验证、可控制的表示。"
cover: "/img/posts/ta-weekly-2026-w49/cover.webp"
catalog: true
draft: false
excludeFromSummary: true
categories: [周刊]
tags: [周刊, Rendering, Materials, Subsurface Scattering, HDR, HLSL, DirectX, Dithering]
newsletter:
  kind: digest
  issue: 2026-W49
  periodStart: "2026-11-28"
  periodEnd: "2026-12-04"
---

## 本周速览

本周五项内容共享一条很清晰的工程主线：**外观系统正在把“看起来对”继续拆成“哪些参数在控制它、这些参数能否独立编辑、运行时是否有足够底层能力承接编辑”。** JADE 用同一份 Radiant Foam 同时表达几何与介质，在物理输运与学习残差之间划出明确边界；HoliLight 把图像中的照明压成可编辑的各向异性球面高斯；Hölder Dither 则把图案连通性写成一个连续参数。与此同时，Shader Model 6.10 与 DirectStorage 1.4 把矩阵计算、深度 UAV、分组共享内存和资产解压选择进一步下放给引擎与工具作者。

- **深读：JADE。** 一套 Voronoi / Delaunay Radiant Foam 同时承担可微分光线追踪和有限体积介质求解；闭合表面负责粗糙电介质反射，内部 cell 求解单次散射与扩散，再用可关闭的轻量 MLP 补残差。
- **Shader Model 6.10 正式版。** HLSL LinAlg Matrix 进入 retail，新增 per-wave 工作索引、可变 groupshared、任意 shader stage 的 depth/stencil UAV 与设备级 PSDB；预览版二进制需要重编译，且硬件支持按特性分裂。
- **DirectStorage 1.4 + GACL 1.2。** Zstd 可以选择 CPU 或 GPU 解压；BCn 纹理可在保持 GPU 原生格式的前提下做 Shuffle、BLER 和实验性 CLER 调理，目标从“只压包体”扩展到包体、解压预算和视觉误差三方权衡。
- **Hölder Dither。** 以周期线束的归一化距离为基本函数，用广义 Hölder 均值连续控制图案的并集、交集、覆盖率与连通性；GPU 上是点运算，但连续方向场会破坏等宽笔画，需要量化方向或分区处理。
- **HoliLight。** 用 DINOv2 与 16 个 query 预测 HDR 各向异性球面高斯，再以带渲染损失的 FLUX.2 Klein 生成完整环境光；它适合离线 lookdev 与灯光 blockout，但还不是空间变化、实时可用的照明解。

> 收集窗口：2026-11-28 至 2026-12-04（上海自然日）。五项均在七日主窗口内，本期不使用近两周补充；精选与深读合并为一篇 digest，不另发 Weekend Long Read。

## 精选新闻

### 1. 深读｜JADE：透明外观需要“介质”，不只是另一组颜色参数

**原文发布日期：** 2026-11-29（arXiv v1）  
**来源：** [论文](https://arxiv.org/abs/2611.39801) · [项目页与代码](https://hectorandrade.xyz/jade/)

#### 先建立最小模型

半透明物体的外观至少由三层机制叠加：表面 Fresnel / 粗糙度决定光是否进入；介质的吸收、散射系数与相函数决定光在内部怎样衰减和转向；多次散射又会把局部入射扩散成跨区域的柔和能量。只用 per-point 颜色或 view-dependent residual 拟合照片，可以重建“这一组灯光下长什么样”，却很难回答“把 extinction 减半会发生什么”。

JADE 的核心选择是让同一份 **Radiant Foam** 同时服务于外观重建与介质求解。它从带单目 depth / normal 先验的 SDF 中抽取闭合表面；Voronoi cell 形成体积离散，Delaunay 邻接形成有限体积扩散图。光线穿过 cell 时，仍可用分段体渲染累积颜色：

`C(r) = Σ_k T_k · (1 - exp(-σ_i δ_k)) · c_i(d)`

但最终外观不再只靠这个辐射场。闭合面使用粗糙电介质 GGX；进入物体的光由单次散射与扩散共同处理。扩散部分求解：

`-∇ · (κ ∇φ) + σ_a φ = Q`，其中 `κ = 1 / (3σ'_t)`。

离散后，每盏灯对应一次稀疏线性系统求解。全局 RGB extinction、各向异性 `g`、diffusion gain 与 single/diffusion share 都与视角、灯光独立，因此可以直接编辑。物理介质冻结后，系统才训练一个 3×256、约 15.08 万权重的 MLP 吸收剩余误差；这个 residual 可以关闭，便于检查“物理层到底解释了多少”。

#### 新意不只是“加一个 SSS loss”

许多 neural relighting 方法把几何、材质和间接光混在一个特征场里。JADE 的结构性新意是：**几何离散、可微渲染离散和 PDE 介质离散是同一张图。** 这避免了把重建网格另行体素化、再处理边界错位，也让可编辑光学参数真正作用在求解器上，而不是仅作为网络条件。

论文还展示了一个很有价值的反例：把香皂 extinction 降至四分之一时，参考解亮约 1.7 倍，JADE 亮约 1.4 倍，而仅学习外观的对照反而变暗。数值未完全匹配，却至少沿着正确物理方向变化。对工具作者来说，这比某个固定测试集上多 0.2 dB 更重要——参数编辑不能只是 latent-space 的语义暗示。

#### 结果、性能与限制

真实物体的 held-out light 测试上，JADE 平均 PSNR 35.68 dB，高于 SSD-GS 的 33.95 与 SSS-GS 的 33.79；SSIM 0.685，略低于 SSD-GS 的 0.692；LPIPS 0.028，也不是最优。合成 held-out camera / light 条件下，SSD-GS 以 39.09 dB 略高于 JADE 的 38.51。结论应是“可编辑性与泛化更均衡”，而不是所有画质指标全面领先。

成本同样明确：每个物体在 A100 上训练约 4.7–6.1 小时；一次灯光编辑的介质求解约 0.19–0.23 秒。它是交互式研究系统，不是 UE 每帧 SSS。模型假设均匀介质；没有在重建中处理真正的折射路径；cell 尺度不足以解析光学厚度时，编辑通常只有方向正确、幅度仍有偏差。异质材料、强 glare、未建模 transport 会落入 MLP residual，若残差权重过大，可解释性也会被悄悄吃掉。

#### 对 TA / UE5 的实际价值

生产上最可迁移的不是整套训练系统，而是三条边界：

1. 把 surface lobe、single scattering、diffusion 与 learned residual 分成可单独开关的层，并为每层留 debug view。
2. 把 `σ_t`、albedo / `σ_s`、phase `g` 与 diffusion scale 做成全局或区域级参数，禁止让视角相关网络直接改写它们。
3. 若需要交互编辑，在离线阶段求解一组基函数灯光响应，运行时只组合系数；不要把 0.2 秒稀疏求解误报成实时 shader。

UE5 中可先用一个闭合低模、固定几何厚度和三组已知光学参数建立最小验证：Subsurface Profile / 自定义 shading model 为表面基线，离线体扩散或体素近似为介质基线，再加一张有严格能量上限的 residual LUT。分别编辑 extinction、`g` 与灯色，看亮度、透光半径和背光轮廓是否沿预期方向变化。

**阅读成本与建议：** 50–70 分钟。先看 Figure 1、3、5、6、7，建立表示、编辑与误差边界；再读 Sections 3.1–3.7、4.3–4.4 与 limitations。补充材料最值得看 S2.3 的负结果和 S6；不要只看最终 render，重点比较 residual 开关与参数外推。

### 2. Shader Model 6.10 正式版：矩阵、Wave 工作分配与 Depth UAV 一起进入可用接口

**原文发布日期：** 2026-12-02  
**来源：** [Microsoft DirectX Developer Blog](https://devblogs.microsoft.com/directx/agility-sdk-1-621-retail-and-shader-model-6-10/) · [AMD 支持矩阵](https://gpuopen.com/learn/amd-directx12-agility-sdk-december-2026/)

#### 发生了什么与关键接口

Agility SDK 1.621 与 DXC 1.10.2611 把 Shader Model 6.10 推入 retail。此前预览过的 **HLSL LinAlg Matrix** 现在可正式部署，但 API 签名已有变化，预览版 shader 必须重编译，不能把旧 DXIL 当作兼容产物直接发货。

本次最值得引擎作者注意的能力有五组：

- **LinAlg Matrix。** 在 HLSL 中提供面向硬件矩阵单元的类型与运算，用于 neural texture、NRC、denoiser 或小型 shader inference。微软文章引用厂商样例称 NRC 推断可达 4–10×，但这是特定实现与硬件下的第三方数据，不能泛化成所有矩阵 shader 的收益。
- **Group Wave introspection。** `GetGroupWaveIndex()` / `GetGroupWaveCount()` 让 thread group 内的 wave 可以稳定认领任务，减少依赖固定 wave size 的手写索引。
- **可变 groupshared。** `[GroupSharedLimit(N)]` 声明上限，实际容量由设备报告；这给 tile / kernel 自适应留出空间，但 AMD 当前支持表仍保留 32 KB / 28 KB 默认限制，不能按规范最大值想当然。
- **Depth / stencil UAV。** 任意 shader stage 可读写深度模板 UAV，适合 compute-based depth processing、可编程 resolve 与某些 decal / visibility 管线；必须正确处理 plane 与 layout，不能把它当普通单平面颜色纹理。
- **PSDB 与调试。** `ID3D12Device17::SetDefaultPrecompiledShaderCacheSession` 提供设备级默认预编译 shader cache；`DebugBreak()` 可在一次编译后由 PSO / state object 开关，并可能触发 DX Dump。

`TriangleObjectPositions()` 还能从 acceleration structure 暴露命中三角形顶点，`ClusterID()` 也在接口中；但 clustered geometry 的 retail 路径预计到 2027，当前仍不应作为量产依赖。

#### 性能、限制与落地点

“SM 6.10 可用”不等于每张卡支持全部特性。LinAlg 当前在 AMD RX 9000 / AI PRO、部分 Intel Arc / Core Ultra 与 NVIDIA RTX 上有不同驱动前提；其他能力又有各自矩阵。正确做法是按 feature 查询、建立 fallback，并把 shader binary 与驱动 / Agility SDK 版本记录进 cache key。

对 UE5 团队，这不是升级项目设置就能获得的免费能力。Stock Material Editor 不会自动暴露新 intrinsic；要实验 LinAlg、depth UAV 或 PSDB，需要自定义 RHI / plugin、Global Shader 或引擎分支。建议从一个封闭 compute pass 开始：同一小型 MLP 分别实现 scalar/vector baseline 与 LinAlg path，记录编译结果、寄存器 / LDS、占用率、端到端 GPU 时间和跨厂商 fallback，避免只引用峰值矩阵吞吐。

**阅读成本与建议：** 15–25 分钟。优先读 LinAlg、Group Wave、Variable Group Shared、UAV Depth 与硬件支持附录；做引擎集成时再读 PSDB 与 DebugBreak。所有预览 shader 都应纳入重编译清单。

### 3. DirectStorage 1.4 + GACL 1.2：纹理压缩开始同时优化包体、解压位置与视觉误差

**原文发布日期：** 2026-12-01  
**来源：** [Microsoft DirectX Developer Blog](https://devblogs.microsoft.com/directx/directstorage-1-4-and-the-game-asset-conditioning-library-1-2-are-now-available/)

#### 发生了什么与核心技术

DirectStorage 1.4 新增 Zstandard 解压，既可走 CPU，也可走开源 GPU compute shader；调用方可以按 GPU 预算选择执行位置。GDeflate 仍以低延迟见长，Zstd 则通常提供更好的包体压缩率，因此这不是单向替换，而是把“磁盘 / 下载体积”和“加载时 CPU / GPU 预算”变成显式选择。

Game Asset Conditioning Library 1.2 针对 BCn 纹理增加三层预处理：

- **Shuffle** 是无损重排，官方样例称在 Zstd 之上还能再缩小最多约 10%；加载时由 DirectStorage unshuffle。
- **BLER** 是可调有损压缩，覆盖 BC1–BC5 与 BC7；官方给出的上限是 PSNR 不低于 40 dB 时最多约 50% 缩小。
- **CLER** 用机器学习感知指标优化 BC1，仍标为 experimental；BC7 split mode 则从实验状态提升。

关键点是 conditioned 数据在解码后仍回到 GPU 原生 BC 格式，不要求运行时改成另一套纹理解码器。它更像 cook-time 的码流重参数化与受控误差注入。

#### 限制与 TA 实践价值

PSNR 40 dB 不代表 PBR 资产一定安全。法线的角度误差、roughness 的高光宽度变化、mask 的阈值漂移、HDR LUT 的暗部 / 高亮误差，都可能在像素 PSNR 很高时仍显著影响最终 render。官方“最多”数字也必须在自己的资产分布、Zstd level 与 I/O 路径上复测。

UE5 当前工作流不会自动接入这套链路。可先离线抽样 200–500 张真实 cooked BC 纹理，按 BaseColor / Normal / ORM / Mask / UI 分类，对比原始 BC、Zstd、Shuffle+Zstd 与不同 BLER 档位。指标至少包括包体、CPU/GPU decode throughput、copy queue / compute queue 干扰、streaming stall，以及固定 HDRI 下的最终帧差；法线另算角度误差，roughness 另看高光面积。

AMD RX 9000 在旧驱动上还有 DirectStorage 创建 GACL PSO 的崩溃已知问题，官方建议 Adrenalin 26.11.2 或更新版本。评测机器、驱动和 shader cache 状态必须一并记录。配套的 `GameAssetConditioningDemo` 与 `GpuDecompressionBenchmark` 比只看博客百分比更值得先跑。

**阅读成本与建议：** 15–20 分钟。先看 Zstd CPU/GPU 选择与 GACL 三种模式，再直接运行两个 sample；美术管线负责人应把误差评估放在最终材质 render，而不只放在纹理 diff。

### 4. Hölder Dither：用一个连续指数控制线束图案的并、交与连通性

**原文发布日期：** 2026-11-28（arXiv v1）  
**来源：** [论文](https://arxiv.org/abs/2611.39169) · [交互演示](https://people.tamu.edu/~ergun/software/dithering/Holder_Dither.html)

#### 核心算法与新意

方法先为每组平行线定义周期三角距离：

`M(t) = 2 · |t - floor(t + 1/2)|`

`g_i(x) = M(n_i · (x - p_i) / T_i)`

其中 `n_i` 控制方向，`p_i` 控制相位，`T_i` 控制周期。多个 `g_i` 再通过 generalized Hölder / power mean 合成。指数 `p → -∞` 时趋向最小值，对应白色条带的并集；`p → +∞` 时趋向最大值，对应交集；`p = 0` 为几何平均。改变 `p` 就能连续调整覆盖率、节点形状与连接方式，而不必在几套离散 hatch shader 之间硬切。

论文证明，在其他参数固定时，黑色覆盖率随 `p` 单调不减；但面积覆盖率不等于感知亮度，显示分辨率、对比度、gamma 和观看距离仍会改变结果。这更适合作为“可控图案生成器”，不能直接宣称是保真 halftoning。

#### 实现陷阱、性能与落地点

算法按像素求值，适合 UE Post Process Material 或 compute shader；论文展示交互效果，却没有跨 GPU 的 FPS / ms 表，因此本期不虚构实时预算。真正容易踩坑的是方向场：若把法线写成连续变化的 `n(x)`，隐式函数梯度会变为 `∇F = n + J_n^T(x-p)`，线条厚度约为 `2ε / ||∇F||`，于是方向旋转处会莫名变粗或变细。论文使用有限方向量化 / 分区稳定的 line pencils 保持局部等宽，代价是区域边界可能出现相位断裂。

UE5 原型可读取 SceneColor luminance 和低分辨率结构张量方向，将方向量化为 8 或 16 档；用两到三组 pencils 与可调 `p` 生成图案，再把相位锁在稳定的 screen / world anchor 上。必须专门测试镜头平移、TAA / TSR、动态分辨率和透明合成：论文未解决视频时域一致性，静帧漂亮不代表运动中可用。

**阅读成本与建议：** 30–45 分钟。优先读 Sections 3.3–3.6、4、5.2–5.4，以及 Figures 12、15–19；随后用在线演示扫一遍 `p`、周期和方向。限制部分关于连续方向场、全局笔画连通和 flat-region instability 最值得保留在实现笔记里。

### 5. HoliLight：把单张图里的照明压成可编辑 ASG，再生成完整 HDR 环境

**原文发布日期：** 2026-12-01（arXiv v1）  
**来源：** [论文](https://arxiv.org/abs/2612.02776) · [项目页](https://lvsn.github.io/HoliLight)

#### 发生了什么与核心原理

HoliLight 同时做三件事：从输入图理解可见灯、预测完整 HDR 环境图、用新光照重打输入场景。它把透视图像视作球面上的裁剪，用 **SpheRoPE** 按每个像素的射线方向编码位置，避免普通 2D 位置编码把相同球面方向当成不同坐标。

理解分支以 DINOv2-Large 提取特征，16 个 learned query 各自预测一个 anisotropic spherical Gaussian：方向、角宽 / 朝向、HDR 颜色与存在概率。训练用 Hungarian matching，将方向、色度、对数强度与 existence 共同配对，因此输出天然是一小组可编辑光源 lobe，而不只是低分辨率 env map。

生成分支微调 FLUX.2 Klein 4B，采用 flow matching 加 rendering loss。HDR 先经过平滑 PU21 编码；训练中每 8 步执行一次 4-step 推断，把结果解回线性辐亮度，再乘预计算的九球 transport matrix，与 GT render 做 RMSE。这个 loss 直接约束“环境图照到物体上是否产生相似结果”，比只比较 lat-long 像素更接近 lookdev 目标。

#### 结果、限制与 TA 价值

论文在 40 个由 GPT-6 Astra 生成的 Blender 合成场景上报告：in-frame relighting PSNR 21.93，对照 SyncLight 为 16.20；out-of-frame 为 17.99 对 14.53。环境图指标多数领先，但 benchmark 是小规模合成集，比较方法的信息支持与开源程度也不完全一致，不能直接等同真实片场或游戏资产泛化。

模型训练还使用 LuxRemix OLAT 合成数据与 5,938 张来自 Poly Haven、Laval 等来源的 HDR 环境图；真实图像的伪标签由 SAM3 灯具分割再拟合 ASG。小灯、异常灯型与遮挡灯可能被漏掉。更根本的限制是它只估计相机位置附近的一份远场照明，不是随 3D 位置变化的 light field；它会改变既有光照效果，却不会自动在画面中新增或移动真实灯具，也没有实时性能主张。

对 TA 而言，16 个 ASG 是很实用的交换层：可先把每个 lobe 近似成 UE 的 Directional / Rect / Point light 或 IES 候选，生成 HDRI 只作为补充；随后在灰球、镜面球、ColorChecker 与固定曝光下校准强度。它适合离线 HDRI 初始化、参考图灯光拆解和 lookdev blockout，不应未经验证直接成为最终 lighting rig。

**阅读成本与建议：** 25–35 分钟。先看 Figures 1–3 与 Sections 3.1–3.4，再看 Tables 1–4 和 limitations。复现者重点追 PU21 编码、ASG matching 与每 8 步一次的 rendering-loss 路径；美术使用者先判断 ASG 灯位是否比最终 HDRI 更可靠。

## 优先阅读顺序

| 优先级 | 内容 | 阅读成本 | 为什么先看 |
| --- | --- | --- | --- |
| 1 | JADE | 50–70 分钟 | 本期深读；把表面、介质、PDE 与残差明确拆层，并给出可编辑性失败边界。 |
| 2 | Shader Model 6.10 | 15–25 分钟 | 会直接影响下一轮 HLSL、neural shader、compute depth 与 shader cache 试验的技术底座。 |
| 3 | DirectStorage 1.4 + GACL 1.2 | 15–20 分钟 | 适合立即建立纹理 cooking / streaming 基准，收益与风险都能量化。 |
| 4 | Hölder Dither | 30–45 分钟 | Shader 实现短、视觉反馈快，但要认真处理方向量化与时域稳定。 |
| 5 | HoliLight | 25–35 分钟 | ASG 表示很有启发，当前更适合离线 lookdev 与灯光草模，而非运行时集成。 |

## 本周动手实验

**在 UE5 做一个 8 方向量化的 Hölder Dither Post Process。** 这是本周最容易在半天内得到可验证结论的技术点。

1. 将 SceneColor 转线性 luminance，在 1/4 分辨率求 Sobel / structure tensor 主方向。
2. 对方向分别使用连续角度、8 档量化和 16 档量化；在全分辨率生成两组正交 line pencils。
3. 实现稳定的 power mean：对接近 `p = 0` 使用 log-domain 几何平均，避免直接除零；限制输入下界，防止负指数溢出。
4. 用 luminance 映射阈值，用 `p` 单独控制连接形态；不要让 `p` 同时承担所有明暗映射。
5. 固定一次镜头横移、旋转和动态分辨率序列，记录 GPU ms、黑色覆盖率、线宽方差与逐帧差分。若连续角度看似更顺却闪烁 / 变宽，就能直接验证论文指出的 `J_n` 问题。

建议先不用 TSR 历史做修复；先把 screen-space phase、world-space anchor 和方向量化三种稳定策略分开比较。只有确认抖动来源后，再考虑 temporal filter，否则历史累积很容易掩盖线宽与相位错误。

## 趋势观察

Neural Rendering 正从“直接生成最终像素”退一步，重新寻找可编辑中间表示。JADE 的光学参数、HoliLight 的 ASG、Hölder Dither 的函数指数都把外观变化绑定到可解释旋钮；学习模块仍存在，但被放在物理层之后或表示转换之间，而不是吞掉全部语义。

底层 GPU 接口也在配合这条趋势。Shader Model 6.10 把矩阵、wave 分工、共享内存和 depth UAV 暴露得更直接，DirectStorage / GACL 则允许工具链显式选择“压多少、在哪里解、视觉误差花在哪”。TA 的职责会更靠近接口设计：为参数定义作用域、fallback、误差预算与验证视图，而不只是把新算法接进渲染器。

## 来源与核验

- 收集截止为 2026-12-04 09:05（UTC+8）；五项原文均发布于 11 月 28 日至 12 月 2 日，全部落在本期七个上海自然日内。未使用未来内容，也未用近两周条目补位。
- JADE 的提交日期、方法、稀疏求解、训练 / 编辑耗时、真实与合成指标、extinction 编辑及限制按 arXiv v1 正文与补充材料交叉核对。论文为 CC BY 4.0；正文未搬运原图，以上述 Figure / Section 定位替代，避免为单张图引入额外裁切与字体可读性问题。
- Shader Model 6.10 以 Microsoft 官方 1.621 retail 文章为主，硬件差异用 AMD GPUOpen 支持表复核。4–10× 仅保留为特定厂商 NRC 样例，不写成通用收益；Clustered Geometry 仍按 preview 处理。
- DirectStorage / GACL 的模式、上限数字、sample 与驱动已知问题均来自 Microsoft 官方文章；“最多 10% / 50%”未外推为项目保证。
- Hölder Dither 的日期、公式、单调覆盖率结论、方向场线宽问题与限制按 arXiv v1 全文核对；论文虽为 CC BY 4.0，本期仍以交互演示和精确章节链接为主，不复制图版。
- HoliLight 的数据、SpheRoPE、ASG、PU21 / rendering loss、评测与限制按 arXiv v1 和作者项目页核对。论文页面未标出可直接复用的开放插图许可，因此未转载原图。
- 固定检查了 [Unreal Engine 官方 YouTube 频道](https://www.youtube.com/@UnrealEngine/videos) 与 Epic 官方技术更新；本窗口内未确认到技术密度和可核验程度足以替换上述五项的新视频，因此不为固定检查项凑数。
- 封面为本期生成的概念图，以 Radiant Foam、介质光路、ASG lobe 与矩阵 shader 为视觉隐喻；不是论文插图，不含第三方品牌或文字。
