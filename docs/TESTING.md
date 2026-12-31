# 验证方法

使用现代 Node.js，无需构建。测试文件不参与玩家页面加载。

- `node tests/tempo.cjs` 按固定种子跑开局与后期样本，打印首个主动移动、首杀、首次升级、高威胁预告、精英、受击、峰值和最长无敌无目标间隔。开启辅助时程序不将辅助舵向计入主动移动。
- `node tests/objectives.cjs` 验证任务目标、存档恢复和 12 种规则的探索难度样本。
- `node tests/browser.cjs` 在临时端口启动只读预览并用 Playwright 驱动 Edge，退出时停止预览。需在开发机安装 Playwright，或把环境变量 PLAYWRIGHT_PATH 指向已安装的包。可用 CHANNEL 更换浏览器通道。
- `node tests/browser.cjs https://yiqi-cockpit-hud.yqbros.chatgpt.site/` 直接检查固定站点，末尾可再指定预期版本号。实际浏览器载入页面资源并检查战斗、声音总线、存档、手机布局与经典入口。

## 机制与进度

- `node tests/links.cjs`、`node tests/maneuvers.cjs`、`node tests/trajectory.cjs` 分别核对强化联动、任务技法与位移轨迹和命中顺序。
- `node tests/builds.cjs`、`node tests/boss.cjs` 检查武器和升级组合、三阶段首领战。看各样本结果，统计自动驾驶胜率时不能推断玩家表现。
- `node tests/objectives.cjs --all` 和 `node tests/voyages.cjs --matrix` 跑全部战役、支线选择组合。时长口径见 [支线说明](VOYAGES.md)。
- `node tests/storage.cjs` 检查存档隔离、导入损坏保护、旧格式迁移与分岔恢复。已有本地标签时可附加 `--history` 测试旧版实码。
- `node tests/economy.cjs` 检查机库与航行日志结算，`node tests/liveries.cjs` 在 Edge 渲染三款战机的涂装并检查缓存。

## 浏览器

- `node tests/atlas.cjs` 从真实入口检查 23 种窗口下的总览、缩小视角和两类任务轨道。遍历 12 个星区的 120 个节点，每组实开末项简报，再用双指缩放，触屏起飞并复核存档和 Enter 续飞。可附加固定网址。
- `node tests/music-browser.cjs --audio-only` 独立检查 HTTP 和本地文件播放、五曲的解码电平、循环接缝、武器动态和警报避让，见 [音频记录](AUDIO.md)。

- `node tests/duels.cjs` 在 Edge 中依次从演练星图进入前三个星区的首领航段。分别使用飞弹、光矛、速射，探索难度，关闭辅助。通过按键和点击完成锁定后立即暂停、核对目标距离、相移、升级、观测三种预告和结算。默认帧钟 2 倍；环境变量 YiQi_TEST_SPEED=1 为正常速度，YIQI_CAPTURE_DIR 指定已有截图目录。可追加网址测线上，记录实际胜败，不将胜利当作固定结果。

- `node tests/audio.cjs` 测试音量、暂停、恢复、换曲和请求次数。`node tests/scenes.cjs` 检查星区与高压航段。
- `node tests/modes.cjs` 用按键和模拟触控操作全部 12 种任务。默认把动画时间乘 6，可设置环境变量 `YiQi_TEST_SPEED=1` 使用实时时钟。
- `node tests/route-browser.cjs` 用 5 倍帧钟从主界面飞完《七号靠桥》，中途刷新，返航后检查日志中的 BA 选路、配置和重飞入口。
- `node tests/layout.cjs` 以 0.4 倍帧钟检查 23 种窗口以及模拟触屏操作，不用于评估性能。
- `node tests/flight-browser.cjs` 用 4 倍帧钟实飞首关、机库换装、窄屏日志与续飞、失败和重试，并从第二个标签页推进下一关测试旧结算页覆盖保护。可用 `YiQi_TEST_SPEED=1` 改用正常时钟。
- `node tests/storage-browser.cjs` 在无痕上下文中实测下载、上传、损坏、双标签冲突、失效简报、日志返回与模拟配额失败。以上五个浏览器脚本均可附加固定站点 URL。默认测试本地，不改动玩家进度。
- `node tests/touch.cjs` 通过浏览器双点触控输入检查同时移动和施放技能，以及旋转、取消触摸、刷新后的技能记录。另有 `node tests/completion.cjs`，导入构造的满进度档案，核查 15 个窗口在三位数点数与完整分岔记录下的表现。这两个脚本均可附加固定站点 URL。
- `node tests/music-browser.cjs` 对五首曲目逐首测量 HTTP 状态、播放进度和独立音乐总线。默认走本机 HTTP。`node tests/classic.cjs` 检查旧版四个模式、航点、跳跃、扫描、配电与诊断。默认从本地文件打开。两者均可附加固定站点 URL。
- `node tests/performance.cjs --rate=4 --runs=2` 在 1600 × 900 的王牌演练中测量帧间隔。可选 `--baseline` 从本地标签 v2.7.0 读取旧脚本，交替测量两版。较高的模拟 CPU 降速倍率用于暴露长帧，不能等同于指定手机或显卡。

场景图与配乐来源分别见 [美术](VISUALS.md)、[配乐](AUDIO.md)。自动模拟和浏览器脚本均不能证明真人留存、移动设备性能或商店上架资格。
