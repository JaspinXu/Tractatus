/** 查询、判断、动作，都用文字里的那半句话当名字。真实项目里，这里会去调 git、CI 和一个模型。 */
const lines = { C1: 6, C2: 180, C3: 45 };
export default {
  'judge whether a file is a secret': ({ file }) => /keys|secret|\.env/i.test(file),
  'look up the size of a change': ({ change }) => lines[change],
  'merge a change': ({ change }) => console.log(`  [git] merge ${change}`),
  'ask a person about a change': ({ person, change }) => console.log(`  [chat] @${person}: is ${change} meant to go out?`),
};
