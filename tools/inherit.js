// wkx uses only util.inherits, not the Node runtime.
export function inherits(child, parent) {
  child.super_ = parent;
  Object.setPrototypeOf(child.prototype, parent.prototype);
}
