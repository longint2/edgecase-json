// Apply exclusions to the private parsed trees, never to the caller's text.
// Only delete object members. Removing array entries would shift later paths.
function segments(pointer) {
  if (typeof pointer !== 'string' || !pointer.startsWith('/') || /~(?![01])/.test(pointer)) {
    throw new TypeError('Expected a non-root JSON Pointer for --ignore');
  }
  const parts = pointer.slice(1).split('/');
  if (parts.length > 257) throw new RangeError('Ignore path exceeds depth limit');
  return parts.map(s => s.replaceAll('~1', '/').replaceAll('~0', '~'));
}

function omit(node, parts, depth) {
  const field = parts[depth];
  const last = depth === parts.length - 1;
  if (node instanceof Map) {
    if (last) return node.delete(field);
    return omit(node.get(field), parts, depth + 1);
  }
  if (!Array.isArray(node)) return false;
  if (last) throw new TypeError('--ignore cannot remove array elements');
  if (field === '*') {
    let matched = false;
    for (const item of node) {
      if (omit(item, parts, depth + 1)) matched = true;
    }
    return matched;
  }
  if (!/^(0|[1-9][0-9]*)$/.test(field)) throw new TypeError('Expected an array index or * in --ignore');
  return omit(node[field], parts, depth + 1);
}

export function excludeFields(a, b, paths, key) {
  if (!Array.isArray(paths)) throw new TypeError('Expected an array of ignore paths');
  const rules = paths.map(pointer => {
    const parts = segments(pointer);
    if (key !== undefined) {
      if (parts[0] !== '*') throw new TypeError('With --key, ignore paths must start with /*/');
      if (parts[1] === key) throw new TypeError('Cannot ignore the matching key');
    }
    return {pointer, parts};
  });
  // Process descendants first and break ties consistently across CLI order.
  rules.sort((x, y) => y.parts.length - x.parts.length ||
    (x.pointer < y.pointer ? -1 : x.pointer > y.pointer ? 1 : 0));
  for (const {pointer, parts} of rules) {
    const left = omit(a, parts, 0);
    const right = omit(b, parts, 0);
    if (!left && !right) throw new TypeError('Unused or repeated ignore path: ' + JSON.stringify(pointer));
  }
}
