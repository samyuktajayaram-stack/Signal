// What the pod needs from the page it sits on. main.js fills these in for X or Instagram.
export const hooks = {
  column: el => el,              // the feed column, so a card can sit beside it
  textEl: () => null,            // the element holding a post's words
  highlight: () => {},           // mark one phrase in a post (or clear with null)
  check: async () => {},         // ask Claude about a post; resolves when its cues are updated
  autoCheck: () => false         // check a post with Claude when it's opened?
};
