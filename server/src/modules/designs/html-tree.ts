import { defaultTreeAdapter, DefaultTreeAdapterMap } from 'parse5';

export type Node = DefaultTreeAdapterMap['node'];
export type ParentNode = DefaultTreeAdapterMap['parentNode'];
export type ChildNode = DefaultTreeAdapterMap['childNode'];
export type Element = DefaultTreeAdapterMap['element'];

export const isElement = (node: Node): node is Element =>
  defaultTreeAdapter.isElementNode(node);

export const attributeOf = (
  element: Element,
  name: string,
): string | undefined =>
  element.attrs.find((attribute) => attribute.name === name)?.value;

/** All elements below a node, outermost first. */
export function elementsIn(parent: ParentNode): Element[] {
  return parent.childNodes
    .filter(isElement)
    .flatMap((element) => [element, ...elementsIn(element)]);
}

export function textIn(parent: ParentNode): string {
  return parent.childNodes
    .map((node) => {
      if (defaultTreeAdapter.isTextNode(node)) return node.value;
      return isElement(node) ? textIn(node) : '';
    })
    .join('');
}
