// Ambient declarations for the custom globals the shared modules attach to the
// page (loaded via plain <script> tags, so they live on window/globalThis).
// Typed loosely as `any` for now; can be tightened into a real Pop API later.
export {};

declare global {
  interface Window {
    // deno-lint-ignore no-explicit-any
    Pop?: any;
    // deno-lint-ignore no-explicit-any
    PopPlanCore?: any;
    // deno-lint-ignore no-explicit-any
    PopProfileCore?: any;
    // deno-lint-ignore no-explicit-any
    PopContent?: any;
    // deno-lint-ignore no-explicit-any
    PopContentPacks?: any;
    // deno-lint-ignore no-explicit-any
    PopMathsCore?: any;
    // deno-lint-ignore no-explicit-any
    PopPlacement?: any;
    // deno-lint-ignore no-explicit-any
    PopTeacherCore?: any;
  }
  // deno-lint-ignore no-var no-explicit-any
  var Pop: any;
  // deno-lint-ignore no-var no-explicit-any
  var PopPlanCore: any;
  // deno-lint-ignore no-var no-explicit-any
  var PopProfileCore: any;
  // deno-lint-ignore no-var no-explicit-any
  var PopContent: any;
  // deno-lint-ignore no-var no-explicit-any
  var PopMathsCore: any;
  // deno-lint-ignore no-var no-explicit-any
  var PopPlacement: any;
  // deno-lint-ignore no-var no-explicit-any
  var PopTeacherCore: any;
}
