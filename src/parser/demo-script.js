// Format: file name contains `demo-video-script`; the `## Script` section is one video, CMP-01.
const ANY_HEAD = /^(#{1,6}) (.*)$/;
const strip = (s) => s.replace(/\*\*/g, '').trim();

export default {
  name: 'demo-script',
  matches: (path) => path.split('/').pop().includes('demo-video-script') && path.endsWith('.md'),
  parse(path, text) {
    const file = path.split('/').pop();
    let video = null;
    let open = false;
    text.split('\n').forEach((raw, i) => {
      const line = raw.replace(/\r$/, '');
      const head = ANY_HEAD.exec(line);
      if (head) {
        if (head[1].length === 2) {
          open = head[2].trim() === 'Script';
          if (open && !video) video = { id: 'CMP-01', title: 'SRA long-form demo', file, line: i + 1, blocks: [] };
        } else if (open && head[1].length > 2) video.blocks.push({ t: 'cue', text: strip(head[2]) });
        return;
      }
      if (open && line.startsWith('>')) {
        const say = strip(line.replace(/^>\s*/, '')).replace(/^["“”]+|["“”]+$/g, '').trim();
        if (say) video.blocks.push({ t: 'say', text: say });
      }
    });
    return video ? [video] : [];
  },
};
