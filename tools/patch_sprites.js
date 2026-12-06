const fs = require('fs');
const p = 'game/build/web-mobile/assets/main/index.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes("_proto.syncItemSprites")) { console.log('ALREADY'); process.exit(0); }

// 1) 增加 cc 符号
const declOld = `  var _createForOfIteratorHelperLoose, cclegacy, Node, Layers, Label, sys, Color, UITransform, Graphics, MATS, CFG, MAT_NAME, LEVELS;`;
const declNew = `  var _createForOfIteratorHelperLoose, cclegacy, Node, Layers, Label, sys, Color, UITransform, Graphics, MATS, CFG, MAT_NAME, LEVELS, assetManager, Sprite, SpriteFrame, Texture2D;`;
if (!s.includes(declOld)) { console.log('DECL_MISS'); process.exit(1); }
s = s.replace(declOld, declNew);

const setOld = `      UITransform = module.UITransform;
      Graphics = module.Graphics;
    }, function (module) {
      MATS = module.MATS;`;
const setNew = `      UITransform = module.UITransform;
      Graphics = module.Graphics;
      assetManager = module.assetManager;
      Sprite = module.Sprite;
      SpriteFrame = module.SpriteFrame;
      Texture2D = module.Texture2D;
    }, function (module) {
      MATS = module.MATS;`;
if (!s.includes(setOld)) { console.log('SET_MISS'); process.exit(1); }
s = s.replace(setOld, setNew);

// 2) 构造里建贴图层
const ctorOld = `          this.gDyn = mk('Dyn', 2);
          var hud = new Node('Hud');`;
const ctorNew = `          this.gDyn = mk('Dyn', 2);

          // 散料贴图层（精灵图方案）
          this.itemSprites = [];
          this.itemFrames = {};
          this.itemArtReady = 0;
          var its = new Node('Items');
          its.layer = Layers.Enum.UI_2D;
          its.addComponent(UITransform).setContentSize(this.w.L.w, this.w.L.h);
          wr.addChild(its);
          its.setSiblingIndex(3);
          this.itemRoot = its;
          for (var si0 = 0; si0 < 64; si0++) {
            var nd0 = new Node('It' + si0);
            nd0.layer = Layers.Enum.UI_2D;
            nd0.addComponent(UITransform).setContentSize(44, 44);
            var sp0 = nd0.addComponent(Sprite);
            sp0.sizeMode = Sprite.SizeMode.CUSTOM;
            sp0.trim = false;
            nd0.active = false;
            its.addChild(nd0);
            this.itemSprites.push(sp0);
          }
          this.loadItemArt();

          var hud = new Node('Hud');`;
if (!s.includes(ctorOld)) { console.log('CTOR_MISS'); process.exit(1); }
s = s.replace(ctorOld, ctorNew);

// 3) 两个方法
const mAnchor = `            this.labels.push(lb);
          }
        }
`;
const methods = `            this.labels.push(lb);
          }
        }
        _proto.loadItemArt = function loadItemArt() {
          var _this3 = this;
          var names = ['metal', 'plastic', 'paper', 'glass'];
          var _loop = function _loop(i) {
            var n = names[i];
            assetManager.loadRemote('items/' + n + '.png', { ext: '.png' }, function (err, tex) {
              if (err || !tex) {
                console.warn('[art] item load fail', n, err);
                return;
              }
              var sf = new SpriteFrame();
              sf.texture = tex;
              _this3.itemFrames[n] = sf;
              _this3.itemArtReady++;
            });
          };
          for (var i = 0; i < names.length; i++) _loop(i);
        };
        _proto.syncItemSprites = function syncItemSprites() {
          var w = this.w;
          var i = 0;
          if (this.itemArtReady > 0) {
            for (var k = 0; k < w.items.length; k++) {
              var it = w.items[k];
              var sf = this.itemFrames[it.mat];
              if (!sf || i >= this.itemSprites.length) continue;
              var sp = this.itemSprites[i++];
              sp.spriteFrame = sf;
              var d = Math.round(it.r * 2.5);
              sp.node.getComponent(UITransform).setContentSize(d, d);
              sp.node.setPosition(this.sx(it.x), this.sy(it.y), 0);
              sp.node.active = true;
            }
          }
          for (; i < this.itemSprites.length; i++) {
            var sp2 = this.itemSprites[i];
            if (sp2.node.active) sp2.node.active = false;
          }
        };
`;
if (!s.includes(mAnchor)) { console.log('METHOD_MISS'); process.exit(1); }
s = s.replace(mAnchor, methods);

// 4) 每帧同步
const dyOld = `          var g = this.gDyn;
          g.clear();
          this.drawDecorDyn(g);`;
const dyNew = `          var g = this.gDyn;
          g.clear();
          this.drawDecorDyn(g);
          this.syncItemSprites();`;
if (!s.includes(dyOld)) { console.log('DYN_MISS'); process.exit(1); }
s = s.replace(dyOld, dyNew);

fs.writeFileSync(p, s);
console.log('OK');
