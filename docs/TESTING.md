# 验证方法

使用现代 Node.js，无需构建。测试文件不参与玩家页面加载。

- `node tests/tempo.cjs` 按固定种子跑开局与后期样本，打印首个主动移动、首杀、首次升级、高威胁预告、精英、受击、峰值和最长无敌无目标间隔。开启辅助时程序不将辅助舵向计入主动移动。
- `node tests/objectives.cjs` 验证任务目标、存档恢复和 12 种规则的探索难度样本。
- `node tests/browser.cjs` 在临时端口启动只读预览并用 Playwright 驱动 Edge，退出时停止预览。需在开发机安装 Playwright，或把环境变量 PLAYWRIGHT_PATH 指向已安装的包。可用 CHANNEL 更换浏览器通道。
- `node tests/browser.cjs https://wangxp7.github.io/Astra-Cockpit-HUD/` 直接检查固定站点，末尾可再指定预期版本号。实际浏览器载入页面资源并检查战斗、声音总线、存档、手机布局与经典入口。

场景图与配乐来源分别见 [美术](VISUALS.md)、[配乐](AUDIO.md)。自动模拟和浏览器脚本均不能证明真人留存、移动设备性能或商店上架资格。
