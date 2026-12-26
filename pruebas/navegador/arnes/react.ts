import { Component, createElement, createRef, StrictMode, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { Grafico, type ControlGrafico } from "chartree-svg/react";

class Limite extends Component<{ children: ReactNode }, { error?: string }> {
  state: { error?: string } = {};
  static getDerivedStateFromError(e: Error) {
    return { error: e.message };
  }
  render() {
    return this.state.error ? createElement("p", { id: "error" }, this.state.error) : this.props.children;
  }
}

const control = createRef<ControlGrafico>();
const arbol = (props: object) =>
  createElement(StrictMode, null,
    createElement(Limite, null, createElement(Grafico, { ...props, ref: control } as never)));
let raiz: Root;

Object.assign(window, {
  R: {
    control,
    pintar(props: object) {
      raiz ??= createRoot(document.querySelector("#g")!);
      flushSync(() => raiz.render(arbol(props)));
    },
    hidratar(props: object) {
      raiz = hydrateRoot(document.querySelector("#g")!, arbol(props));
    },
    desmontar: () => flushSync(() => raiz.unmount()),
  },
});
