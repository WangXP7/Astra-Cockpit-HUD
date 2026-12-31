# 深空美术来源

## v3.1.0 · 星图导航

本版沿用开发过程中使用内置 imagegen 生成的三份原创图像。星体、航路和任务均可独立定位。

- [深空星云](../assets/stellar-cloud.webp) 作为远景，随视角小幅移动。
- [星球图集](../assets/worlds.webp) 提供多种地貌和大气，导航画布另绘轨道、光环和绕行卫星。
- [异形天体图集](../assets/anomalies.webp) 为裂帆矿带、曙光中继站、雷鸣海、盐环孤岛提供彗体、气旋、水团和碎晶。
- [全星图](evidence/12-atlas.jpg) 和 [星区航线](evidence/12-orbit.jpg) 为浏览器实拍。航标与文字保留为可聚焦元素，开启减少动态效果后停止巡航光点与卫星动画。

## v3.0.0 · 轨道出港

新增内置 imagegen 原创场景，游戏内使用 WebP。以下为构图摘要，非逐字提示：

- [指挥机库](../assets/command-hangar.webp)：冷白装甲、黄黑挂架、湿地反光、琥珀导引灯，飞船停在右侧舱门前，左侧阴影留给菜单。
- [轨道船坞](../assets/orbital-dock.webp)：深蓝星球弧面、舱外轨道建筑和逆光。以整幅图作第一星区背景，场上敌我、弹道、瞄具均实时绘制。
- [YiQi 字标](../assets/wordmark.svg) 使用独立矢量路径。机身、武器和特效在 hulls.js、render.js 中绘制。

### 交火画面拆解

按 reverse-engineer-anything 的证据分级，参考 [《解限机》Steam 商店](https://store.steampowered.com/app/2452280/) 发布的五幅截图。编号按本次商店接口顺序，非连续帧。

| 可见现象 | YiQi 的设计选择 |
| --- | --- |
| 图 1、2 的命中位置紧邻目标血条、测距和标记 | 主炮目标动态双括号、命中短闪、手动锁定留金色标记；飞船两侧改用盾量与能量弧 |
| 图 1、4 的外围速度感强，交火点仍清晰 | 相移期向外围放射速度线，固定世界坐标和准星；减少动态效果时关闭 |
| 图 3 的背部推进光形成展开的轮廓；图 4、5 的飞行轨迹与落点可区分 | 使用原创的三束蓝白推进翼、弯曲导弹尾迹、光矛内芯、碎片及冲击波 |

这里只能核对静态画面。未取得游戏客户端或 REA 运行证据，无法据此确定其镜头、按键时序、锁定算法、粒子参数或引擎。未将参考游戏的画面、模型或代码打包。下文为初版场景记录。

本项目于 2026-12-29 使用内置 imagegen 生成四张场景，各生成一次。原始位图全部保留在项目 assets 中。驾驶舱图标、战斗舰艇、目标与场景特效由本项目绘制。原版行星素材见 [ORIGIN](ORIGIN.md)。画面来源记录用于追溯，未作第三方权属审查。

## [keyart.png](../assets/keyart.png)

```text
Use case: stylized-concept. An original cinematic key art plate for a polished high budget adult science fiction game. Widescreen landscape, 2048x1152. Absolutely no text, no logos, no marks, no HUD. A single unique hero spacecraft in a dramatic THREE QUARTER dorsal rear view, travelling from lower left toward upper right; the distant nose at 79% x 32% y, tail at 58% x 58% y. The whole ship at right centered around 68% of image width and 48% height, spans about 43% width. Rugged real hard-surface engineering: sharp arrowhead fuselage, ivory ceramic armor with bold but restrained diagonal burnt orange stripes on two angular swept delta wings, deep graphite titanium mechanical panel gaps, dark smoked angular cockpit, bright blue ion engines and two luminous blue thrust trails drifting down left, small panel stamps without letters. Sunlight grazing the craft edges, excellent read of a beautifully designed, credible workhorse interceptor, striking realistic detail. Behind it, a huge dark ice-blue planetary limb sweeping from lower right toward upper right across frame with bright sun over the horizon near 82% x, thin electric sky-blue atmosphere, ruined distant orbital ring scaffolding, a few suspended fragments, sparse deep space stars, vast dramatic layered depth. Cool graphite blacks and deep desaturated navy shadows, warm silver sunlight, rare tangerine highlights. Graphic two-value composition. Keep the entire left 39% mostly black open empty negative space with just subtle stars for title typography to be added later, keep bottom 20% dark shadows. Rich contrast and filmic lighting, elegant premium space opera box artwork, in focus, no humans, no landscapes, no blur haze, no explosive war, no typography or lettering, no additional ships.
```

## [ice.png](../assets/ice.png)

```text
Use case: stylized-concept. An original realistic cinematic matte painting looking DOWN from orbit into the cold sapphire dark side of an enormous frozen ocean world, vast partially illuminated striated sea ice with shadowy fractured plates, scattered tiny blue lights of glacial colonies far below. Thin brilliant glacial turquoise atmosphere arcs high at the upper right beyond which genuine black space with a few sharp stars and minute shattered orbital elevator fragments. Quiet blue light filtering across a distant glacier. Ultra detailed movie quality grounded hard science fiction orbital photography. Strong scale. COMPOSITION: wide horizontal 16:9 2048x1152. This is a subtle backdrop for a top down flying action game; center 65% mostly dark ink-blue and low-contrast, illuminated detail at the right and top edges only. No spaceship or characters or weapons. No HUD, lettering, emblems, grids, text, watermark or graphic overlay of any kind, natural photograph only.
```

## [ember.png](../assets/ember.png)

```text
Use case: stylized-concept. Wide 16:9 2048x1152 seamless cinematic space battle BACKGROUND only, looking down from orbit at a huge dark volcanic moon that stretches along the left edge. The night-side surface is obsidian, highly detailed, with a few scattered fire-orange hairline lava fissures. At upper left, warm golden sunlight grazes a thin atmospheric rim, broken monumental ancient orbital station peeking into the frame along the extreme left, rusted trusses and huge derelict ring fragments seen silhouetted against a very deep umber nebular dust cloud and subtle milky starfield. Center, lower center and right are predominantly shadowy charcoal space, expansive quiet black night sky, subtly textured, lots of dark breathing room for flying action. Epic science fiction blockbuster VFX shot, realistic cinematic lighting not oversaturated, ominous mood. No spaceships or fighters, no visible humans, no weapon trails, no explosion, NO icons, typography, UI, guides, grids, logos or other text. No border.
```

## [rift.png](../assets/rift.png)

```text
Use case: stylized-concept. Dark grandiose cosmic fantasy in a realistic science fiction astronomical photograph wide horizontal 2048x1152. A giant irregular veil of violet and faded magenta interstellar gas, a very delicate silvery-gold accretion disc around a dark void near the upper right, marble swirling dust and fine stars, minuscule fractured dark crystalline planets along the far edges. The scene is expansive and luminous along upper right and extreme edges; the whole central 60% remains nearly black, a shadowed field of subtle deep indigo stardust with quiet breathing room for gameplay. Cinematic true black exposure with very selective glints of purple and pale amber, faint and elegant, no overexposure. High quality AAA space opera environment background, fine VFX texture, immense sense of scale. No starships, no cockpit, nothing in foreground, NO text, symbols, watermark, icons, infographic or UI.
```
