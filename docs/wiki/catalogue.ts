import type { Character, Script } from '../../src/studies.ts'

type Text = [en: string, zh: string]
type Specimen = {
  file: string
  box: [x: number, y: number, width: number, height: number]
  phrase: string
  feature: Text
  look: Text
  brush: Text
  gap: Text
  practice: Text
}
type Work = {
  name: string
  han: string
  reading: string
  work: Text
  history: Text
  technique: Text
  credit: Text
  links: [name: Text, url: string][]
  specimens: Record<Character, Specimen>
}

export const catalogue: Record<Script, Work> = {
  regular: {
    name: 'Regular', han: '楷书', reading: 'Kǎishū',
    work: ['Duobao Pagoda Stele', '多宝塔碑'],
    history: [
      'Yan Zhenqing wrote the inscription for a Buddhist pagoda in 752. This Northern Song rubbing records the shapes cut into the stone. Look for firm entries and a change of weight where the brush turns.',
      '唐天宝十一年（752），颜真卿为多宝塔书碑。这里选用北宋拓本，拓片保存的是石上刻痕。先看起笔的分量，再看转折时的粗细变化。'
    ],
    technique: ['顿笔 · dùnbǐ — briefly press down', '顿笔 · dùnbǐ　稍按再行'],
    credit: ['Tokyo National Museum, TB-1371. Northern Song rubbing, plates 05–06 via Shuge. Noncommercial study use.',
      '东京国立博物馆藏，TB-1371。北宋拓本，书格图版 05、06。限非商业学习使用。'],
    links: [
      [['Shuge · plates', '书格图版'], 'https://www.shuge.org/view/song_ta_duo_bao_ta_bei/'],
      [['Museum', '馆藏记录'], 'https://www.tnm.jp/modules/r_exhibition/index.php?controller=item&id=2370'],
      [['CC BY-NC 4.0', 'CC BY-NC 4.0'], 'https://creativecommons.org/licenses/by-nc/4.0/']
    ],
    specimens: {
      mountain: {
        file: 'duobaota-06.jpg', box: [825,1101,130,130], phrase: '直詣寶山',
        feature: ['Three firm uprights', '竖画厚重'],
        brush: ['The thick uprights stand out, but the shared path makes them taller and closer together than in the rubbing.',
          '竖画的厚重感出来了，共用路径的三个峰仍比原拓高而紧。'],
        look: ['The middle peak has a broad cap. The right upright drops below the thin bar that holds the three together.',
          '中竖上端宽厚，底横较细，右竖下端探出横画。'],
        gap: ['The study catches the weight contrast. The left corner of the rubbing is squarer.',
          '习作拉开了横竖的粗细差，原拓左下角还要方一些。'],
        practice: ['Draw the middle peak first. Let the brush settle as you turn the lower left corner.',
          '先写中竖。写到左下角时，略按一下再向右行笔。']
      },
      person: {
        file: 'duobaota-05.jpg', box: [1866,925,162,162], phrase: '廣平人也',
        feature: ['A wedge at the right foot', '捺脚如楔'],
        brush: ['The broad foot is visible. The shared path puts the fork closer to the centre than in the rubbing.',
          '捺脚已经铺开，共用路径的交点比原拓靠中间。'],
        look: ['The left leg thins steadily. The right stroke crosses it high up, broadens, then cuts out to a point.',
          '撇逐渐变细，捺在高处与撇相交，按出捺脚再向右出锋。'],
        gap: ['The study opens into a broad foot. Its underside still curves more than the sharp cut in the rubbing.',
          '习作的捺脚已铺开，下沿还比原拓圆。'],
        practice: ['Lift gently through the left leg. On the right leg, wait until the last third to press.',
          '撇画一路轻提。写捺时，行至后三分之一再按。']
      },
      water: {
        file: 'duobaota-06.jpg', box: [1704,1680,168,168], phrase: '若注瓶水',
        feature: ['A deep central hook', '中钩沉着'],
        brush: ['The central hook gathers weight. The gap between the left arm and stem stays wider than in the rubbing.',
          '中钩有了分量，左边与中竖的间距还比原拓大。'],
        look: ['The central stroke extends below both sides. A short hook turns left against the wide foot on the right.',
          '中间的竖钩比两侧低。钩向左挑，与右边宽阔的捺脚呼应。'],
        gap: ['The study keeps the deep hook and pointed foot. The hook bends more gradually than it does in the rubbing.',
          '习作保留了低钩与捺尖，钩的转折还比原拓缓。'],
        practice: ['Pull the centre straight down, collect the tip, then spring up to the left.',
          '中竖直下，收拢笔锋，再向左上挑出。']
      }
    }
  },
  clerical: {
    name: 'Clerical', han: '隶书', reading: 'Lìshū',
    work: ['Cao Quan Stele', '曹全碑'],
    history: [
      'The Eastern Han inscription honours the official Cao Quan. In this rubbing the characters sit low and spread sideways. Watch where a stroke widens before the tip rises, a finish often called a swallow’s tail.',
      '东汉《曹全碑》记述曹全的生平与政绩。字势扁平，横向舒展。留意长画末段铺毫再提起的动作，收尾形似燕尾。'
    ],
    technique: ['燕尾 · yànwěi — a flared, lifted finish', '燕尾 · yànwěi　铺毫后提锋'],
    credit: ['University of Tokyo General Library, 曹全碑 A006263. IIIF images 17, 03 and 14, cropped and resized.',
      '東京大学総合図書館所蔵《曹全碑》A006263。选用 IIIF 第 17、03、14 图，已裁切并调整尺寸。'],
    links: [
      [['Rubbing album', '拓本图册'], 'https://da.dl.itc.u-tokyo.ac.jp/portal/assets/387b7d37-6cae-7fb2-0de7-83eaf8b563e3'],
      [['Beilin Museum', '西安碑林博物馆'], 'https://www.beilin-museum.com/index.php?a=index&aid=2996&c=View&lang=en&m=home'],
      [['Reuse terms', '利用条件'], 'https://www.lib.u-tokyo.ac.jp/ja/library/contents/archives-top/reuse']
    ],
    specimens: {
      mountain: {
        file: 'cao-quan-17.jpg', box: [380,365,290,290], phrase: '華山鄉',
        feature: ['A triangle under the peak', '中峰留三角'],
        brush: ['A change of brush width can soften the turns. It cannot make the central fork on a straight downstroke.',
          '改变笔画宽度能使转角圆润，却无法在笔直的中竖下方写出分叉。'],
        look: ['The centre forks above a low arch. Spot the tiny triangle of dark paper and the two short, outward tips.',
          '中竖下方分叉，与微拱的底画围成小三角。两旁的短竖向外张开。'],
        gap: ['The guide opens the small triangle. Its arch is more even than the one on the stone.',
          '习作留出了小三角，底画的弧度还比碑上匀称。'],
        practice: ['Keep the two outside peaks short. Imagine a small tent resting on the ridge.',
          '两侧的峰写短些，中间像在山脊上架了一顶小帐篷。']
      },
      person: {
        file: 'cao-quan-03.jpg', box: [331,346,330,330], phrase: '穀人也',
        feature: ['A long, lifting tail', '短撇长捺'],
        brush: ['The brush fans at the foot. The equal reach of the two legs hides the most distinctive feature of this example.',
          '笔锋在捺脚铺开，两腿却仍然接近等长，短撇长捺的特征不明显。'],
        look: ['The short left leg gives almost all the room to the right stroke. It swells low, then turns up at the tip.',
          '短撇把大半空间留给长捺，捺画在低处铺开，末端向上提起。'],
        gap: ['The study shifts the fork to the left. Its tail rises less sharply than the one in the rubbing.',
          '习作把交点移到左边，收尾的上扬还比原拓缓。'],
        practice: ['Use just the left third for the first stroke. Let the second travel almost the whole width.',
          '第一笔只占左边三分之一。第二笔徐徐向右，用足余下的空间。']
      },
      water: {
        file: 'cao-quan-14.jpg', box: [354,112,342,342], phrase: '水灾害',
        feature: ['Two arms spread wide', '左右舒展'],
        brush: ['The left arm finishes bluntly. The shared path keeps a deep hook where this example has a short upright.',
          '左边有了厚收的感觉。共用路径仍是深钩，原拓却是短竖。'],
        look: ['A straight, short centre stands between two wide arms. The left curls into a blunt end and the right opens into a fan.',
          '中竖短直，左右两边舒展。左边回弯厚收，右边捺脚如扇面展开。'],
        gap: ['The study separates the arms and shortens the stem. The right fan in the rubbing has a deeper lower edge.',
          '习作缩短了中竖，拉开了两臂。原拓捺脚的下缘更低。'],
        practice: ['Leave a sliver of daylight on both sides of the centre. Save the broadest contact for the right.',
          '中竖两侧各留一线空白。把最宽的一笔留给右边。']
      }
    }
  },
  running: {
    name: 'Running', han: '行书', reading: 'Xíngshū',
    work: ['Orchid Pavilion Preface', '兰亭序'],
    history: [
      'Wang Xizhi wrote the preface in 353. His original is lost. The Shenlong copy shown here is a Tang work traditionally attributed to Feng Chengsu. Follow the changing tilt and the fine trails between heavier marks.',
      '王羲之于公元 353 年作《兰亭序》，原迹已佚。这里选用唐摹神龙本，传为冯承素所摹。顺着粗细变化和笔画间的空白，观察行笔方向。'
    ],
    technique: ['提笔 · tíbǐ — lighten the brush as it moves', '提笔 · tíbǐ　边行边提'],
    credit: ['Palace Museum, Beijing. Shenlong copy. Public domain photograph on Wikimedia Commons, retrieved via BHCC.',
      '北京故宫博物院藏，神龙本。维基共享资源公有领域图像，经 BHCC 获取。'],
    links: [
      [['Palace Museum', '故宫博物院'], 'https://www.dpm.org.cn/collection/handwriting/228279.html'],
      [['Photograph', '原图'], 'https://commons.wikimedia.org/wiki/File:LantingXu.jpg'],
      [['BHCC', 'BHCC'], 'https://github.com/Lingggao/BHCC']
    ],
    specimens: {
      mountain: {
        file: 'lantingxu.jpg', box: [3788,439,96,96], phrase: '會稽山陰',
        feature: ['A rising baseline', '底画上扬'],
        brush: ['The light entries and quick releases read clearly. The shared baseline stays nearly level.',
          '起收轻快，底画的上扬幅度还很小。'],
        look: ['The bottom stroke climbs from left to right. A fine entry curves into a much heavier right edge.',
          '底画从左向右上扬。右竖细入，行到下端逐渐变重。'],
        gap: ['The study carries the upward tilt. The lower right corner in the copy is more compact.',
          '习作写出了上扬之势，摹本的右下角更紧凑。'],
        practice: ['Start low at the left and let your hand rise as you cross. Lift before starting the right peak.',
          '左边起得低，向右行时逐渐抬高。提笔后再写右峰。']
      },
      person: {
        file: 'lantingxu.jpg', box: [2379,766,140,105], phrase: '夫人之相與',
        feature: ['A light handover', '撇捺轻接'],
        brush: ['Both tips narrow early. The shared gesture closes the small gap between strokes that gives the copy its rhythm.',
          '两笔很早就收尖。共用路径使撇捺相连，少了摹本交接处的空隙。'],
        look: ['The left leg disappears into a fine tip. A light second entry swings away to the right and finishes lower.',
          '左撇迅速收尖。第二笔轻起，顺势向右荡出，落点低于左撇。'],
        gap: ['The study preserves the gap between the strokes. The heavy part of the right stroke in the copy extends further towards the tip.',
          '习作保留了撇捺之间的空隙，摹本捺画饱满的部分更靠近笔尖。'],
        practice: ['Sweep left, lift and return through the air. Set down lightly for the right stroke.',
          '向左撇出，提笔空中回带，再轻轻落笔向右。']
      },
      water: {
        file: 'lantingxu.jpg', box: [3269,1316,138,112], phrase: '流觴曲水',
        feature: ['A high flick, a low sweep', '高撇低捺'],
        brush: ['The last stroke thins early. It still travels down the sheet, while the example sweeps out sideways.',
          '末笔较早提起，走势仍然偏下，摹本却是横向舒展。'],
        look: ['The small stroke at upper right darts towards the centre. The last stroke changes direction and slips out sideways.',
          '右上短撇向中间疾行，末笔换向，顺势向右侧轻出。'],
        gap: ['The high flick and low exit are visible. The copy compresses the turns at the centre more tightly.',
          '习作保留了高撇低捺，摹本中部的转折更聚拢。'],
        practice: ['Keep the upper right stroke quick. Carry its direction through the lift into the last sweep.',
          '右上短撇写得轻快，提笔时保留方向感，接着写最后一捺。']
      }
    }
  }
}
