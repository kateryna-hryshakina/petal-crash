let loading;
export function loadDragonBones() {
  if (window.dragonBones) return Promise.resolve(window.dragonBones);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/dragonbones-core.min.js', import.meta.url).href;
    script.onload = () => resolve(window.dragonBones);
    script.onerror = () => {
      script.remove();
      loading = undefined;
      reject(new Error('DragonBones could not load.'));
    };
    document.head.append(script);
  });
  return loading;
}

export function createBoneRig(db, data, armatureName) {
  const proxy = {
    dbInit() {}, dbClear() {}, dbUpdate() {}, dispatchDBEvent() {},
    hasDBEventListener() { return false; },
  };
  // The canvas renderer consumes slot transforms and colours directly.
  class CanvasSlot extends db.Slot {
    static toString() { return '[class CanvasSlot]'; }
    _initDisplay() {}
    _disposeDisplay() {}
    _onUpdateDisplay() {}
    _addDisplay() {}
    _replaceDisplay() {}
    _removeDisplay() {}
    _updateZOrder() {}
    _updateVisible() {}
    _updateBlendMode() {}
    _updateColor() {}
    _updateFrame() {}
    _updateTransform() {}
    _identityTransform() {}
    get opacity() { return this._colorTransform.alphaMultiplier; }
    get redMultiplier() { return this._colorTransform.redMultiplier; }
  }
  class Factory extends db.BaseFactory {
    constructor() {
      super();
      this._dragonBones = new db.DragonBones(proxy);
    }

    _buildArmature(build) {
      const armature = db.BaseObject.borrowObject(db.Armature);
      armature.init(build.armature, proxy, null, this.dragonBones);
      return armature;
    }
    _buildSlot(_build, data, armature) {
      const slot = db.BaseObject.borrowObject(CanvasSlot);
      const display = {};
      slot.init(data, armature, display, display);
      return slot;
    }
  }

  const factory = new Factory();
  factory.addDragonBonesData(new db.ObjectDataParser().parseDragonBonesData(data, 1));
  const armature = factory.buildArmature(armatureName);
  const clock = factory.dragonBones.clock;
  clock.add(armature);
  return {
    armature,
    advance(seconds) { factory.dragonBones.advanceTime(seconds); },
    dispose() {
      clock.remove(armature);
      armature.dispose();
      factory.clear(true);
      factory.dragonBones.advanceTime(0);
    },
  };
}
