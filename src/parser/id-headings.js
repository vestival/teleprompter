// Format: `## CMP-02. Title` / `### L1. Title` headings, `> "spoken"` quote lines, `**0:00**` cue lines.
const ID_HEAD = /^(#{2,3}) ([A-Z]+-?\d+)\. (.+)$/;
const ANY_HEAD = /^(#{1,6}) (.*)$/;
const CUE_LINE = /^\*\*\d+:\d+/;

const strip = (s) => s.replace(/\*\*/g, '').trim();

export default {
  name: 'id-headings',
  matches: (path) => path.endsWith('.md'),
  parse(path, text) {
    const file = path.split('/').pop();
    const videos = [];
    let cur = null;
    let level = 0;
    text.split('\n').forEach((raw, i) => {
      const line = raw.replace(/\r$/, '');
      const id = ID_HEAD.exec(line);
      if (id) {
        cur = { id: id[2], title: strip(id[3]), file, line: i + 1, blocks: [] };
        level = id[1].length;
        videos.push(cur);
        return;
      }
      const head = ANY_HEAD.exec(line);
      if (head) {
        if (!cur) return;
        if (head[1].length <= level) cur = null;
        else cur.blocks.push({ t: 'cue', text: strip(head[2]) });
        return;
      }
      if (!cur) return;
      if (line.startsWith('>')) {
        const say = strip(line.replace(/^>\s*/, '')).replace(/^["“”]+|["“”]+$/g, '').trim();
        if (say) cur.blocks.push({ t: 'say', text: say });
      } else if (CUE_LINE.test(line)) {
        cur.blocks.push({ t: 'cue', text: strip(line) });
      }
    });
    return videos;
  },
};
