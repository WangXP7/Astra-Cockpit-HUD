/* ASTRA • 返航灯链 — declarative campaign data, usable as a classic script or in Node. */
(() => {
  'use strict';
  const sectors = [], missions = [];
  const rules = {
    hunt:      { name: '歼灭', tip: '清除本段全部敌机，优先击落远程炮艇。' },
    escort:    { name: '护航', tip: '保护货轮抵达终点，击落敌机可加快航程。近身用护盾配电开屏障可修复货轮。' },
    salvage:   { name: '打捞', tip: '飞近收齐残骸，随后撤离。扫描期间回收可补充 11 点护盾。' },
    survey:    { name: '勘测', tip: '按序靠近信标，使用扫描完成校准。' },
    defense:   { name: '守站', tip: '消灭所有来敌，确保空间站存活。护盾配电下在站旁开屏障可修复 32 点。' },
    intercept: { name: '截击', tip: '拦下越线的突防艇。靠近或扫描可解除隐蔽。' },
    mines:     { name: '扫雷', tip: '扫描可发现隐雷。标记期间用脉冲拆除水雷可避免殉爆。' },
    capture:   { name: '接管', tip: '守在通讯圈内完成接管。敌群尚在时开启屏障可提速 65%。' },
    rescue:    { name: '营救', tip: '在供氧耗尽前靠近救生舱，扫描可补氧。' },
    convoy:    { name: '领航', tip: '依次穿过航门。巡航配电或相移穿门会重置相移并补充 12 能量。' },
    siege:     { name: '破阵', tip: '先摧毁护盾锚，再集中火力击毁旗舰。' },
    boss:      { name: '决战', tip: '击退前锋，在三阶段决战中摧毁首领。' },
  };

  // Each letter assembles one authored six-craft element. Only 0–2 are tutorial elements.
  // The order in the string is the actual arrival order, including relief gaps between heavy wings.
  const type = { s: 'scout', l: 'lancer', g: 'gunner', p: 'splitter',
                 w: 'warden', m: 'mine', c: 'carrier', v: 'weaver' };
  const wing = {
    0: 'ssssg', 1: 'sslgsssg', 2: 'ssgslsgslgg',
    A: 'sssgsl', B: 'gslssg', C: 'lsslgs', D: 'gssggs', // scouts, crossfire, charges, artillery
    E: 'mslgss', F: 'ssmgms', G: 'pgssls', H: 'ssplsg', // mines, minefield, fragmentation
    I: 'wsslgs', J: 'sgwsls', K: 'vlsgss', L: 'sgvsgl', // guard screen, flanking weavers
    M: 'cssgls', N: 'slscsg', O: 'mlsgpg', P: 'gspmgs', // launch bays, ambush cutters
    Q: 'wsggvl', R: 'lvslgs', S: 'cgsswg', T: 'ssgsps', // fortified and fast strike wings
    U: 'vsmslg', V: 'pwsgsl', W: 'sgcslv', X: 'wsmgsl', // coordinated escorts
    Y: 'lgvpsg', Z: 'gsmscs',
  };
  for (const key of Object.keys(wing)) wing[key] = Array.from(wing[key], k => type[k]);

  function chart(name, en, story, hazard, palette) {
    sectors.push({ id: sectors.length, name, en, story, hazard, palette });
  }
  // Ordinary / elite stage. Hazard is inherited from the sector unless specified.
  function W(formation, flight, quota = 1, hazard = sectors[sectors.length - 1].hazard) {
    const enemies = Array.from(flight).flatMap(key => wing[key]);
    return { formation, enemies, quota, hazard, elite: false };
  }
  function E(...args) { return { ...W(...args), elite: true }; }
  function mission(rule, title, brief, outro, stages, boss = null, bossName = null) {
    const id = missions.length, sector = sectors.length - 1, slot = id % 6;
    missions.push({ id, sector, slot, rule, title, brief, outro, stages, boss, bossName });
  }

  chart('开普勒港', 'KEPLER PORT', '所有返航灯同时熄灭。奥德赛号离港时，只有一颗报废探针还在呼救。', 'none', 0);
  mission('hunt', '灯灭之后', '离开泊位，击落闯入航道的无人机。', '07 号探针发来第一串坐标。发报人写着你的舰名。', [
    W('fan','0'), W('wedge','1'), E('pincer','2'),
  ]);
  mission('survey', '迟到的回声', '依次扫描失步的港口信标，追查异常回音。', 'K–12 信标记下了同一句求救。回声竟比原信号早到六秒。', [
    W('line','AABCA',2), E('fan','BACDA',2), W('wedge','DAACAB',3), E('cross','BCADBA',3),
  ]);
  mission('rescue', '白色尾灯', '从交叉火力中接回失去动力的引航员。', '引航员阿澜带回一张手绘星图。十二段灯链被人整齐划掉。', [
    W('fan','BCAAB',3), W('cross','ACBDA',3), E('line','CDBAAB',4), E('pincer','DABACB',4),
  ]);
  mission('escort', '阿特拉斯起锚', '护送载满避难者的阿特拉斯号驶出泊位。', '货轮刚离开船坞，空船位便被港防炮击穿。有人改写了识别码。', [
    W('wedge','ABACD',6), E('pincer','BCADCA',7), W('line','DACBCA',7), E('spiral','CBCABD',8),
  ]);
  mission('defense', '最后一座灯塔', '守住港口空间站，让阿澜接入旧式电台。', '旧电台响了起来。封港命令由一艘早已注销的巡洋舰签发。', [
    W('line','ABCDB',1), E('cross','CDBABC',1), W('pincer','DGABAC',1,'rocks'), E('fan','BAGDBA',1),
  ]);
  mission('boss', '无主的封港令', '突破机群，击毁封锁出口的「铁鳍」。', '铁鳍的舰桥空无一人。导航仪上，下一道指令来自裂帆矿带。', [
    W('wedge','CAABDG'), E('pincer','BCGHAB'), W('line','DCHBAA',1,'rocks'), E('cross','GBACAD'),
  ], 'leviathan', '铁鳍');

  chart('裂帆矿带', 'RIVEN SAIL', '失控的切割机把航道碾成碎屑。矿工们藏在巨石背面，用三短一长的敲击声报平安。', 'rocks', 1);
  mission('salvage', '打捞黑匣', '从矿船残骸中收齐航行记录，脱离碎石带。', '日志显示，矿船在接到返航许可后才关闭了引擎。许可来自一盏熄灭的灯。', [
    W('fan','ABGDAC',4,'none'), W('wedge','FHABCD',5), E('spiral','BAEGCD',5),
    W('line','GDABHE',6,'none'), E('pincer','DEAFCG',6),
  ]);
  mission('mines', '过期的警戒线', '排除矿井外的陈旧水雷，打通救生艇出口。', '第一艘救生艇升空。矿长交出雷区图，图上的出口通向行星背面。', [
    W('line','ABFAE',3), E('fan','BDFAEG',4), W('pincer','AFCHDB',5,'none'),
    W('cross','FDAGFB',5), E('wedge','EFACGD',6),
  ]);
  mission('intercept', '窃码者', '在突防艇穿过封锁线前截住矿井密钥。', '密钥存着阿特拉斯号的名字。那艘民船也在下一批清除名单里。', [
    W('wedge','CBABCA',5,'none'), W('line','BCDEAC',6), E('cross','CGBHCB',6),
    W('fan','DBACGH',7), E('pincer','ACBECC',8,'none'),
  ]);
  mission('capture', '井下广播', '占住矿区通讯节点，恢复工人们的求救频道。', '敲击声变成一句话。「别跟着白灯走。找蓝色的。」', [
    W('fan','GADHBA',2), E('pincer','CCAGBD',2), W('spiral','HADEGA',2),
    W('cross','DBHCBF',2,'none'), E('line','EFGABD',3),
  ]);
  mission('convoy', '蓝灯引路', '依次穿越蓝灯航门，带救生艇绕过采掘机。', '船队穿出碎岩。蓝灯背面刻着曙光中继站的老徽记。', [
    W('line','BHAEAG',4), W('cross','CGFEDB',5), E('wedge','ADGCHB',6,'none'),
    W('pincer','HCAGFD',6), E('spiral','BGFDCC',7),
  ]);
  mission('boss', '铁砧上的星火', '穿过布雷阵列，终止「锻炉」的自动采掘命令。', '锻炉静止了。矿道尽头的裂隙中透出一束蓝光，照亮了整片星尘。', [
    W('fan','FBADHA'), E('line','ECBFAH'), W('wedge','DHGACB',1,'none'),
    W('spiral','HCGDEB'), E('pincer','DCABHG',1,'none'),
  ], 'citadel', '锻炉');

  chart('曙光中继站', 'AURORA RELAY', '星尘隔绝视线。驻站的译码员说同一天已经过去四次，每一次都有一艘船失踪。', 'fog', 2);
  mission('survey', '双重日出', '逐个扫描中继信标，分辨两组日出时间。', '两组日出只相差六秒。阿澜把间隔标在星图上，与港口回音吻合。', [
    W('fan','CGDABA',2,'none'), W('line','GIABDC',2), E('pincer','BDAGHJ',3),
    W('wedge','GIDBCA',3,'none'), E('spiral','AJGBAC',3),
  ]);
  mission('siege', '失声的喉舌', '拆除护盾锚，击穿压制中继站的通讯旗舰。', '电台终于恢复。第一个来电来自六年前失踪的曙光站长。', [
    W('wedge','IACDAB',2), W('spiral','AGJDBC',2), E('cross','IAHBDC',2),
    W('fan','JGDACI',3,'none'), E('pincer','GBIJAD',3),
  ]);
  mission('hunt', '迷雾巡逻队', '搜歼躲在星尘中的警戒机群，确保译码员撤出。', '译码员打开一页手写对照表。六年前的来电，是最近一次出港指令的密文。', [
    W('cross','ACJHBG'), E('line','CIGBFD'), W('spiral','HGABJC'),
    W('pincer','FCAJDI',1,'rocks'), E('fan','GDIBCH'),
  ]);
  mission('defense', '六秒钟的证人', '守住校时站，让两套时钟同时记录下一次袭击。', '敌人先收到了一段尚未发出的撤离命令。每次广播都会暴露下一处避难所。', [
    W('wedge','DCIBAH',1,'none'), W('fan','ABHJDGC'), E('pincer','GHFBDIA'),
    W('line','IDACBHG'), E('cross','JICDABG',1,'none'),
  ]);
  mission('escort', '保持静默', '护送关掉应答器的译码船驶离曙光站。', '译码员从舷窗打出最后一组灯语。有人在用探针替未来的船队发号施令。', [
    W('fan','AHJBCG',6), W('spiral','FBACGD',7), E('cross','DHACIB',7),
    W('line','CDGJAF',8,'rocks'), E('wedge','IABDHGC',9),
  ]);
  mission('boss', '代发人', '突破护卫屏障，摧毁窃听频道的「织时者」。', '织时者失联后，阿特拉斯号收到了第一条没被截听的航线。坐标指向雷暴中心。', [
    W('line','JIBACH'), E('fan','AGIBDE'), W('cross','JCDABI'),
    W('pincer','GIDABCH',1,'storm'), E('spiral','HAGBCD',1,'none'),
  ], 'oracle', '织时者');

  chart('雷鸣海', 'THUNDERSEA', '雷暴每闪一次，海上浮灯就少一盏。守灯人陈鹭在风眼里等了整整九年。', 'storm', 3);
  mission('intercept', '击穿雨幕', '截击借闪光突入的快艇，保住风眼入口。', '战斗记录里留下了另一艘奥德赛号的识别码。它刚刚穿过风眼。', [
    W('wedge','ABKCBD',5,'none'), E('fan','KCBGAB',6), W('cross','JCGDBK',7),
    W('pincer','BDCLKG',7,'fog'), E('spiral','CLABGCK',8),
  ]);
  mission('rescue', '三短一长', '接回被风暴吹散的守灯人，寻找敲击声源头。', '陈鹭带着一只装满蓝玻璃的盒子上舰。她认出了矿工教你的呼救声。', [
    W('fan','ABGDKE',3), W('spiral','FKGADJ',4,'none'), E('cross','AJLEDC',4),
    W('wedge','DCHGBK',5), E('line','BDKGCI',5),
  ]);
  mission('convoy', '风眼学校', '沿守灯人的试飞路线连续过门，校准航向。', '最后一扇门旁停着陈鹭学生的训练机。它的飞行日志只写了一行「老师，别关灯」。', [
    W('wedge','KLBDAC',4), W('pincer','BJAKDG',5), E('fan','DGBLHC',6),
    W('line','CLEHFB',7,'fog'), E('spiral','KBJFCC',8),
  ]);
  mission('capture', '借一道闪电', '夺回浮灯通讯阵列，借雷暴把回信送出去。', '九年前积压的家书终于发出。回复里有一份船坞拆解计划，上面盖着明天的日期。', [
    W('pincer','CLBADI',2,'none'), E('spiral','FJLBDC',2), W('cross','DGIEAK',2),
    W('line','ALKFJI',3), E('fan','CIJGHL',3),
  ]);
  mission('mines', '雷声以外', '排除黏附在灯链上的感应雷，给浮灯留出间距。', '几百盏蓝灯逐个亮起。舷窗外多出一行从未登记过的航标。', [
    W('cross','JLBEFK',4), W('spiral','CBMFAL',5,'none'), E('line','EHDLFJ',6),
    W('fan','KCFDGH',6), E('wedge','FEKJBC',7),
  ]);
  mission('boss', '避雷针', '冲开无人机帘，击毁追逐灯光的「白噪」。', '白噪散架时，盗用你呼号的船浮出云海。它拖着一条由旧船壳串成的长索。', [
    W('wedge','MLCGBD'), W('fan','HDKJEF'), E('pincer','IMBGKF'),
    W('spiral','LCHDMB',1,'fog'), E('line','BCMGKA'),
  ], 'leviathan', '白噪');

  chart('沉钟坞', 'DROWNED BELL', '废船绕着失重船坞缓慢坠落。一旦两艘船壳相撞，远方某座灯塔就会接到错误的坐标。', 'gravity', 4);
  mission('salvage', '不沉的铜钟', '取回飘散的铜质铭牌，避开引力井。', '铭牌上刻着同一个港口，船名却有两份。陈鹭发现其中一份来自尚未下水的船。', [
    W('spiral','ABGIKH',4,'rocks'), W('wedge','MBDLCF',5), E('cross','HCBMDA',6),
    W('pincer','GFJKDM',6), E('fan','JKHIGBD',7),
  ]);
  mission('siege', '断索', '击碎护盾锚，摧毁拖曳船阵的牵引旗舰。', '长索松开，一艘崭新的货船向上浮起。它的注册日期是二十七年后。', [
    W('line','BMKCDI',2), E('pincer','GDJAML',2), W('fan','HNCGBL',3,'none'),
    W('cross','DCBGIK',3), E('spiral','MINBCH',3),
  ]);
  mission('escort', '一船种子', '掩护装有种子库的货船脱离引力井。', '种子库的清单里列着十二种陆生植物。它们都来自已经封闭的旧地球温室。', [
    W('fan','GHJCLM',6,'none'), W('wedge','LKCMAD',7), E('spiral','JBHALN',8),
    W('cross','IMKCGE',8,'rocks'), E('pincer','NCDJBG',9),
  ]);
  mission('survey', '重力听诊', '依次扫描测量浮标，追踪拖船留下的引力尾迹。', '尾迹突然折返，拼出一道完整的门形。门框上还有第 07 号探针的碰撞划痕。', [
    W('cross','ECANGB',2), E('fan','MHGFJB',3), W('pincer','BKMCDI',3,'fog'),
    W('spiral','FIDANL',3), E('line','JKGMHCA',4),
  ]);
  mission('defense', '空船的名字', '守住船名登记站，让幸存者核对两份名册。', '名册错开了二十七年。未来的货轮每次尝试返航，都会在这里留下一个新船壳。', [
    W('line','CMLKAB'), W('pincer','DKMJCG'), E('wedge','ACGIBNL'),
    W('fan','NLJDBKH',1,'rocks'), E('cross','IJNGCBM'),
  ]);
  mission('boss', '摆锤停处', '迎击「停摆」，切断错误登记信号的来源。', '重力潮退去。新旧船壳间露出一条冰封的航线，通往消失的远航医学院。', [
    W('spiral','GKNBID'), E('wedge','BNIHJM'), W('line','JHAELGC'),
    W('pincer','HKCFNIM',1,'ice'), E('fan','DCLGBM'),
  ], 'citadel', '停摆');

  chart('霜镜回廊', 'FROSTGLASS', '一艘医疗船被冻在透明冰层里。船里的人每隔六秒醒来一次，只够说出三个字。', 'ice', 5);
  mission('rescue', '不要睡', '接近被冰流卷走的医疗舱，优先救出值班医生。', '值班医生反复说「醒着吗」。阿澜报出第一个病人的姓名，她才终于松手。', [
    W('line','HCABMK',4,'none'), W('pincer','EBKLJD',4), E('spiral','FCAOBG',5),
    W('fan','BDHMNJ',5), E('wedge','COHGIK',6),
  ]);
  mission('hunt', '冰面上的脚步', '逐段清除在医疗船外游猎的分裂机群。', '引擎声停下后，船舱传来整齐的脚步声。冬眠者们正排队走向应急广播台。', [
    W('fan','PGLBDA'), E('wedge','HGJKBC'), W('cross','GOAFJH',1,'fog'),
    W('spiral','GKPDMCB'), E('pincer','PCHOIBG'),
  ]);
  mission('intercept', '病历不得外传', '追上携带病历的突防艇，封住外传通道。', '病历里的每一位患者都签署了同一份协议，愿意用自己的六秒钟替船队指路。', [
    W('pincer','CLABKR',6), E('line','RDCAGK',6), W('wedge','LBMOCI',7,'none'),
    W('fan','KHGRLC',8), E('cross','CNRBKL',9),
  ]);
  mission('mines', '冷光手术', '排开围绕病房旋转的雷阵，给救护艇让路。', '医生完整苏醒了。她把一枚与探针同号的蓝色病历牌交给陈鹭。', [
    W('spiral','DGFOAB',5), W('fan','PDMFHE',5), E('cross','KEMCJG',6),
    W('line','BHOFNP',7,'rocks'), E('pincer','IEFADO',7),
  ]);
  mission('capture', '病房里的星图', '接管医院通讯节点，调出病历牌的记忆备份。', '07 是一间病房。第一批守灯人在这里用记忆教会了导航机认路。', [
    W('wedge','HIAPKB',2), E('pincer','FONCJB',2), W('line','DHGKML',3),
    W('cross','EGIMLP',3,'fog'), E('fan','JHNGKO',3),
  ]);
  mission('boss', '守夜医师', '避开封锁弹幕，解除「白衣」的隔离命令。', '白衣放下武器，向幸存者亮起绿灯。医疗船的旧导航仪指向一座沐浴日焰的温室。', [
    W('fan','INHDPO'), W('spiral','ARCLJK'), E('pincer','CBMRGFI'),
    W('wedge','MPGJDKA'), E('cross','PKCBDA',1,'none'),
  ], 'oracle', '白衣');

  chart('赫利俄斯温室', 'HELIO GARDEN', '阳光穿过焦黑的穹顶。最后一位园丁拒绝撤离，他正在等一船已经迟到二十七年的种子。', 'flare', 1);
  mission('convoy', '日面小径', '穿过向阳面的航门，给种子船标出进港路线。', '园丁读完货单，问起他女儿的名字。她是二十七年后货船的签收人。', [
    W('line','BANIGD',5,'none'), W('fan','KGMRLH',5), E('spiral','CROFJD',6),
    W('pincer','KLNAGPB',7), E('cross','RHIEMDC',8),
  ]);
  mission('escort', '赶上花期', '击退温室外的无人巡舰，护送种子船入坞。', '舱盖打开，数千枚种子落进培养盘。灯链的第一批发光藻开始苏醒。', [
    W('wedge','MARNBD',6), E('cross','OPGLKH',7), W('fan','RMFBJG',8,'rocks'),
    W('line','KCHIMPA',9), E('pincer','LDNRFEG',10),
  ]);
  mission('rescue', '穹顶破裂', '回收从向阳温室弹出的救生舱，带走园丁们。', '园丁怀里裹着一小罐发光藻。光线随着探针的呼救声一起明灭。', [
    W('cross','BEIDGF',4), W('spiral','JFHCMK',5,'fog'), E('line','OMABKL',5),
    W('pincer','DDNGLFI',6), E('fan','RGCMLAB',6),
  ]);
  mission('siege', '遮阳伞', '摧毁封锁温室的光盾锚，击落焚烧作物的旗舰。', '巨大的透镜缓缓转开。叶面上浮出七道平行条纹，记录着第一批守灯人的航迹。', [
    W('pincer','KIGMLB',2), E('fan','PJHCAQ',3), W('spiral','IGCNBD',3,'none'),
    W('wedge','FLGPMJR',3), E('line','QMCIBDG',4),
  ]);
  mission('hunt', '光合作用', '清除冲向反射镜的敌群，让温室恢复照明。', '发光藻的光谱补齐了蓝灯缺少的波段。陈鹭第一次读懂了求救声的后半句。', [
    W('spiral','AGLQRH'), W('pincer','DCMKJF'), E('fan','FOPBHD'),
    W('cross','LRGQPCJ',1,'storm'), E('line','GQJCBDM'),
  ]);
  mission('boss', '灼日者', '突破灼热天幕，击穿「长昼」的镜面舰甲。', '「别再接我们回来。」这是求救声的后半句。远处一座失去恒星的港口亮起探照灯。', [
    W('cross','JGFQLB'), E('pincer','QKDJCM'), W('fan','CLKPEGR'),
    W('line','NDHGQIA',1,'storm'), E('spiral','ALGDOJ'),
  ], 'citadel', '长昼');

  chart('无昼港', 'GLOAM HAVEN', '这座港口只接收失踪人口。探照灯在星尘中扫过，照出千百张与船员旧照相同的脸。', 'fog', 4);
  mission('defense', '无名来客', '保卫辨认站，挡住试图抹去入港记录的敌群。', '一名访客向陈鹭敬礼。那是她在雷鸣海失踪的学生，仍穿着毕业那天的校服。', [
    W('cross','DLANHBC'), W('line','KIHFRGC'), E('wedge','GSPJKMD'),
    W('spiral','RCFHQGI',1,'gravity'), E('pincer','ILASGKB'),
  ]);
  mission('survey', '倒写的船票', '扫描旧客运码头的验票信标，还原乘客来处。', '每张票的出发地都写着开普勒港。闸机上的乘船时间比现在晚了二十七年。', [
    W('line','HRKCAB',3), E('pincer','BIQJLG',3), W('fan','DCMESK',3,'none'),
    W('cross','CGIPDNL',4), E('wedge','KNJCRBQ',4),
  ]);
  mission('capture', '签收人', '占住海关通讯圈，接通种子船的签收频道。', '大人们都安静下来了。园丁终于听到女儿声音，她说温室的花开得很好。', [
    W('fan','JGHCAM',2,'gravity'), W('wedge','FBMQCK',3), E('spiral','PNICLD',3),
    W('pincer','SRIFAGD',3), E('line','QHGMBLC',4),
  ]);
  mission('salvage', '拆信刀', '回收失踪舰队的信匣碎片，带出港区。', '阿澜拼出完整原文。幸存者发出求救后才发现，返航门会把他们拆成两份。', [
    W('pincer','AFKBDJI',5), E('spiral','FHONCJL',6), W('line','IQLPDMG',6),
    W('fan','SKCGHRO',7,'rocks'), E('cross','PJOLFNC',8),
  ]);
  mission('intercept', '不许登舰', '截住混入客运线的替身艇，不让它们登上货轮。', '替身艇上没有人，只有航行记录。导航机一直把记录当作真正的船员接回家。', [
    W('wedge','CKALRBG',6), W('line','DKRNCBG',7), E('cross','QRCJHCB',8),
    W('spiral','CNLRFSB',9,'storm'), E('pincer','RLCTBCG',10),
  ]);
  mission('boss', '检票终点', '清除替身艇，击毁在码头巡游的「夜渡」。', '夜渡的机腹掉出一排救生舱。学生在其中一只舱盖上认出自己的指纹。', [
    W('spiral','HMCQGIR'), E('line','CKJHSVB'), W('pincer','PFGLDJC',1,'gravity'),
    W('cross','OCHLNMS'), E('fan','TGIBMK',1,'none'),
  ], 'leviathan', '夜渡');

  chart('盐环孤岛', 'HALITE REEF', '远航船队从未真正抵达无昼港。他们的救生舱仍在盐晶之间漂流，等待一束能把自己叫醒的光。', 'rocks', 5);
  mission('mines', '通往水面的路', '清空盐礁边缘的雷区，开出一条起浮通道。', '盐块下露出成群的救生舱。有的还亮着心跳指示灯。', [
    W('line','IFELDOM',5), W('cross','POGKJFB',6), E('pincer','HEXGLOA',7),
    W('fan','JFUOGPL',7,'ice'), E('wedge','PXEKBRD',8),
  ]);
  mission('convoy', '碎晶走廊', '连续穿过碎晶间的航门，为医疗船校好航道。', '医疗船开始融化冰壳。船长发现每个救生舱都被改装成了一盏小小的蓝灯。', [
    W('fan','RNCGUDB',5,'ice'), E('wedge','LEOGKCR',6), W('line','JQICBHK',7),
    W('spiral','VMDHPLB',8), E('cross','KINREJO',9),
  ]);
  mission('hunt', '蛀盐虫', '清理切割救生舱供能线的分裂机群。', '供能线刚接回去，所有心跳灯便重叠成同一种节律。陈鹭说这就是三短一长。', [
    W('pincer','OAPGUIC'), W('fan','GENHDTK'), E('line','PHLOXZC'),
    W('cross','GHTNCVL',1,'storm'), E('spiral','OIMVGPR'),
  ]);
  mission('rescue', '两次毕业', '穿过开裂的盐层，把失踪学员的救生舱接回来。', '真正的学员从舱里坐起来。送别那段旧记录时，他认真地又行了一次礼。', [
    W('cross','LJCTGNB',4,'fog'), E('spiral','FDOIUHQ',5), W('pincer','HNGRCFV',5),
    W('wedge','IVBCNJM',6), E('line','KBXFGOT',7),
  ]);
  mission('siege', '提线者', '击破供能锚，阻止缆索旗舰再次牵走救生舱。', '旗舰的缆索断了。救生舱在真空中散开，露出一台负责记录记忆的旧式主机。', [
    W('wedge','ISALHBM',2), W('pincer','NVLGQEC',3), E('fan','QTDGMLS',3,'gravity'),
    W('line','DVPWJBI',4), E('cross','JXERNHC',4),
  ]);
  mission('boss', '放生', '借盐环切换方位，击破记录主机「琥珀」。', '琥珀最后一次播放出发录音。「一旦迷路，向外环敲三下，再等一声回响。」', [
    W('fan','EGUFPIC'), E('line','QLMHTDV'), W('spiral','RCHVMLO'),
    W('wedge','SIAGKXP',1,'gravity'), E('pincer','BCLNOG'),
  ], 'oracle', '琥珀');

  chart('外环盲点', 'OUTER RIM', '引力透镜把奥德赛号的影像折成两半。只有在这里，陈鹭能听见另一个自己回答「收到」。', 'gravity', 0);
  mission('survey', '写在背光面', '依次扫描外环信标，寻找没有经过反射的回信。', '探针始终没有离开过外环。它把接到的每一段回声都投向开普勒港。', [
    W('cross','IJUCDLA',3,'fog'), W('wedge','HOPFBDK',3), E('spiral','RLKGXDM',4),
    W('pincer','KSGUOVC',4), E('line','MWJPGAB',4,'storm'),
  ]);
  mission('capture', '谁在回答', '控制远端通讯节点，逐个切断错误的回声。', '频道安静下来，一段童声独自响起。「我替你把灯留着。」', [
    W('line','IVHDKNQ',2), E('pincer','SULBJWF',3), W('fan','VPEQNGD',3),
    W('spiral','HBROMCX',3,'ice'), E('cross','DGIQLNA',4),
  ]);
  mission('defense', '天平两端', '守护校准站，把真实舰队与记录投影分开。', '校准站标出了两条重叠的返航线。蓝线通往家园，白线会绕回原地。', [
    W('fan','MBLGTNC'), W('wedge','WGBHCQJ',1,'flare'), E('line','RMCJLPS'),
    W('cross','IXKGWBA'), E('pincer','QDUEBGV'),
  ]);
  mission('escort', '一盏灯的重量', '护送装载旧主机的驳船重新走上蓝线。', '驳船没有留下第二个影子。灯链第一次将一艘真正的船送出了外环。', [
    W('spiral','FDIRKGE',7), E('line','LVHIOPC',8), W('cross','UBLWMGH',9),
    W('fan','JHGNRCV',9,'fog'), E('wedge','KGJDQLN',10),
  ]);
  mission('salvage', '沉默的第七人', '收回探针的存储碎片，把黑匣带离透镜。', '七名志愿者一起录制了引航记忆。第七人的录音里，阿澜听见自己小时候的声音。', [
    W('pincer','GIOKUCV',5,'rocks'), W('spiral','PCJFMWH',6), E('wedge','OWIGANN',7),
    W('line','XKLQRBD',8), E('fan','GJHOILV',9),
  ]);
  mission('boss', '折返线', '穿越折叠航路，击倒维持白线的「双影」。', '白线熄灭。阿澜想起了二十七年前的出发日，她曾答应所有船员一定会让他们回家。', [
    W('wedge','IVDUGKR'), E('line','LRGSHBC'), W('pincer','MWBCKJG'),
    W('fan','QYHLCIN',1,'flare'), E('cross','JLGBOC'),
  ], 'leviathan', '双影');

  chart('白冠熔带', 'WHITE CORONA', '只剩下最后一道故障。导航机死守着七个人许下的承诺，哪怕要拆掉整座星港去造一条不存在的路。', 'flare', 3);
  mission('intercept', '切断供给', '拦截携带火控指令的突防艇，截断增援。', '熔带的维修舰停止拆船。它们转过头，齐齐望向作为指令源的奥德赛号。', [
    W('pincer','CKWIRBH',7,'none'), W('wedge','LRMHJQC',7), E('cross','YCRGXLB',8),
    W('spiral','NBCRDKY',9,'storm'), E('line','RUCLKBG',10),
  ]);
  mission('mines', '逆光排雷', '清除隔离带上的感应雷，重开维修航线。', '维修队沿着蓝线回来，把一副只剩半片的船舵交给阿澜。', [
    W('fan','EBQUPLF',5), E('spiral','DOXJGKH',6), W('pincer','PZFVICK',7),
    W('line','FSLENQO',8,'rocks'), E('cross','XMHODUK',9),
  ]);
  mission('siege', '切开日冕', '先拔除锚点，再摧毁汲取恒星能量的旗舰。', '日冕失去束缚，整条航道重新变暗。破损的半片船舵在黑暗中亮了起来。', [
    W('cross','QNBGYVL',3), W('wedge','JRDHOIS',3), E('line','WMKDLQG',4),
    W('pincer','IFXPCHJ',4,'storm'), E('fan','SOQVBGK',4),
  ]);
  mission('convoy', '手动校舵', '跟随旧船舵的指向，从不断错位的航门中穿过。', '阿澜凭手感校准了最后一道门。陈鹭在入口挂上一块写着「有去有回」的路牌。', [
    W('spiral','HGCWPKR',6,'gravity'), E('pincer','LKMYJAB',7), W('fan','UCGTRQF',8),
    W('cross','KJBIRMS',9), E('wedge','YNPRLCK',10),
  ]);
  mission('hunt', '熔炉逆火', '歼灭最后几支拆解编队，解救被拖走的港口构件。', '构件接通电源，显出「开普勒」四个字。家园就在下一道门后。', [
    W('wedge','YHROFKG'), W('line','UWVDCJM'), E('fan','DNSIHYP'),
    W('pincer','PKFLWRB',1,'ice'), E('spiral','XVCMOAQ'),
  ]);
  mission('boss', '最后的铸件', '突破重装舰阵，瘫痪负责造门的「赤冕」。', '赤冕的熔炉渐渐冷却。导航机要求归还所有记忆，才肯让真正的船队经过。', [
    W('line','NQKVHGW'), E('wedge','SXOHFCK'), W('cross','PGWYJMV'),
    W('spiral','QVCARIG',1,'gravity'), E('pincer','GIRFKH'),
  ], 'citadel', '赤冕');

  chart('归航星海', 'HOMECOMING', '没有两艘船走过相同的归途。灯链重新亮起时，每个守灯人都必须亲自说出一个允许离别的理由。', 'storm', 2);
  mission('rescue', '等一个回答', '逐舱接回守灯志愿者的记忆备份，迎回最后的幸存者。', '阿澜把自己的病历牌插进第七个空位。七个声音终于凑齐。', [
    W('line','UVICDRF',4,'ice'), W('cross','YJACMPB',5,'rocks'), E('pincer','GXWIQHD',6),
    W('fan','HPIRGCU',7,'gravity'), E('spiral','LSMRFON',7),
  ]);
  mission('survey', '第十二段光', '顺着信号逐站扫描，让最后的返航灯链连成一线。', '十二片星区依次亮起。第一次，开普勒港看见的不再是自己的影子。', [
    W('pincer','LKSRFBP',3,'fog'), E('fan','RMYDKIU',3), W('line','ICVZGEQ',4,'flare'),
    W('spiral','JUBFHWL',4,'fog'), E('cross','NVHQTLA',5),
  ]);
  mission('escort', '让老人先走', '护送阿特拉斯号带着第一批乘客沿蓝线返航。', '陈鹭的学生第一个踏上栈桥。他转身对着舷窗敬礼，等老师的船靠岸。', [
    W('fan','KAMLUBG',7,'gravity'), W('spiral','RNZLKPD',8), E('wedge','YPBQJMT',9,'ice'),
    W('pincer','GVLCXIF',9), E('line','QCGHWRD',10,'flare'),
  ]);
  mission('defense', '守灯人归位', '顶住多向突袭，保住开普勒港的最后一道防线。', '港口广播恢复正常。失踪名单上一行行名字慢慢变成了「已到港」。', [
    W('wedge','BGUICQS',1,'rocks'), E('line','CRMWPYD'), W('spiral','HNGRVXZ',1,'fog'),
    W('cross','DLMSJCK',1,'gravity'), E('pincer','QVBRMWG'),
  ]);
  mission('capture', '撤回承诺', '依次接管核心通讯圈，把旧命令改为「允许返航」。', '频道里响起七声确认。导航机移开拦截阵列，却有一艘船拒绝放行。', [
    W('cross','JACFUKP',2,'flare'), W('wedge','FZLIGQH',3,'fog'), E('fan','QVHPDLM',3),
    W('line','SYWBKIR',4,'gravity'), E('spiral','IGCRMVN',4),
  ]);
  mission('boss', '把灯留给后来者', '击败仍在执行旧命令的「七号」，送船队回家。', '07 号探针安静下来。阿澜把蓝灯挂回舷窗，向无人的远方敲了三下。这一次，回响来自港口。', [
    W('wedge','VDLJWQB',1,'fog'), E('spiral','XQMNCRY',1,'flare'), W('cross','KOSVHGW',1,'gravity'),
    W('pincer','YCRQMFJ'), E('fan','RWILGA',1,'none'),
  ], 'oracle', '七号');

  globalThis.AstraCampaign = { sectors, missions, rules };
})();
