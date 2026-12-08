const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, 'VideoPlayerModal.jsx');
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
let source = raw.replaceAll('\r\n', '\n');

const stageStart = source.indexOf('        <div className="lecture-player__stage">');
const controlsStart = source.indexOf('          {/* 5. Custom Bottom Player Control Bar */}');
const clipStart = source.indexOf('          {/* Non-Enrolled Smart Clip Ended: Course Enrollment Overlay */}');
const notesStart = source.indexOf('        {/* Clean Timestamped Notes Section');
if (!(0 < stageStart && stageStart < controlsStart && controlsStart < clipStart && clipStart < notesStart)) {
  throw new Error('Video layout markers did not match');
}

const clip = source.slice(clipStart, notesStart).replace(
  'bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-8',
  'bg-slate-950/95 flex flex-col items-center justify-safe-center overflow-y-auto p-2 sm:p-4',
).replace('mb-3 shadow-xl animate-bounce', 'mb-2 shadow-xl shrink-0').replace('gap-3 mt-5', 'gap-2 mt-2');
const stage = (source.slice(stageStart, controlsStart) + clip).split('\n')
  .map((line, i) => i && line ? '  ' + line : line)
  .join('\n');

const controls = [
'        <div className="lecture-player__controls shrink-0 bg-black px-2 py-1 text-white select-none">',
'          <input',
'            type="range"',
'            min={0}',
'            max={duration || 100}',
'            step={0.5}',
'            value={currentTime}',
'            onChange={handleSeek}',
'            className="block w-full h-5 cursor-pointer accent-amber-500"',
'            aria-label="টাইমলাইন এগিয়ে বা পিছিয়ে নিন"',
'          />',
'          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs min-[420px]:gap-x-2">',
'            <button',
'              type="button"',
'              onClick={togglePlay}',
'              disabled={!isPlayerReady || clipEnded}',
'              className="lecture-player__button bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 disabled:opacity-50"',
"              aria-label={isPlaying ? 'Pause (Space)' : 'Play (Space)'}",
'            >',
'              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}',
'            </button>',
'            <button',
'              type="button"',
'              onClick={(e) => handleSkip(-10, e)}',
'              className="lecture-player__button"',
'              aria-label="-10 সেকেন্ড পেছনে যান"',
'            >',
'              <RotateCcw className="w-3.5 h-3.5" />',
'              <span className="hidden min-[420px]:inline">-10s</span>',
'            </button>',
'            <button',
'              type="button"',
'              onClick={(e) => handleSkip(10, e)}',
'              className="lecture-player__button"',
'              aria-label="+10 সেকেন্ড সামনে যান"',
'            >',
'              <RotateCw className="w-3.5 h-3.5" />',
'              <span className="hidden min-[420px]:inline">+10s</span>',
'            </button>',
'            <button',
'              type="button"',
'              onClick={toggleMute}',
'              className="lecture-player__button"',
"              aria-label={isMuted ? 'আনমিউট করুন (M)' : 'মিউট করুন (M)'}",
'            >',
'              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" />',
'                : volume < 50 ? <Volume1 className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}',
'            </button>',
'            <input',
'              type="range"',
'              min={0}',
'              max={100}',
'              value={isMuted ? 0 : volume}',
'              onChange={handleVolumeChange}',
'              className="hidden sm:block w-20 h-5 cursor-pointer accent-amber-500"',
'              aria-label="ভলিউম"',
'            />',
'            <div className="order-last min-[420px]:order-none font-mono whitespace-nowrap text-[11px] text-slate-300 min-[420px]:mr-auto">',
'              <span className="text-amber-400 font-bold">{currentFormattedTime}</span>',
'              <span className="mx-1 text-slate-500">/</span>',
'              <span>{formatTime(duration)}</span>',
'            </div>',
'            <button',
'              type="button"',
'              onClick={toggleCaptions}',
'              className="lecture-player__button aria-pressed:bg-amber-500/30 aria-pressed:text-amber-300"',
'              aria-label="সাবটাইটেল / CC অন/অফ করুন"',
'              aria-pressed={isCaptionsOn}',
'            >',
'              <Subtitles className="w-3.5 h-3.5" />',
'              <span className="hidden min-[420px]:inline">CC</span>',
'            </button>',
'            <div className="relative">',
'              <select',
'                className="lecture-player__button appearance-none bg-slate-800 pl-2 pr-6 text-amber-300 font-mono"',
'                aria-label="প্লেব্যাক স্পিড পরিবর্তন করুন"',
'                value={playbackRate}',
'                onChange={(e) => handleSpeedChange(Number(e.target.value))}',
'              >',
'                {[0.75, 1, 1.25, 1.5, 2].map((rate) => (',
'                  <option key={rate} value={rate}>{rate}x</option>',
'                ))}',
'              </select>',
'              <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-amber-300" />',
'            </div>',
'            <button',
'              type="button"',
'              onClick={toggleFullscreen}',
'              className="lecture-player__button"',
"              aria-label={isFullscreen || isViewportFullscreen ? 'ফুলস্ক্রিন থেকে বের হন (F)' : 'ফুলস্ক্রিন করুন (F)'}",
'            >',
'              {isFullscreen || isViewportFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}',
'            </button>',
'            {isExpanded && (',
'              <button type="button" onClick={onClose} className="lecture-player__button" aria-label="বন্ধ করুন (Esc)">',
'                <X className="w-4 h-4" />',
'              </button>',
'            )}',
'          </div>',
'        </div>',
'',
].join('\n');

source = source.slice(0, stageStart) + stage + '        </div>\n\n' + controls + '\n' + source.slice(notesStart);
source = source
  .replace('  FileText,\n', '')
  .replace('className="flex-1 overflow-y-auto bg-slate-950', 'className="lecture-player__details min-h-0 flex-1 overflow-y-auto bg-slate-950')
  .replace('className="bg-slate-950 border-t border-slate-800/80 px-3', 'className="lecture-player__details bg-slate-950 border-t border-slate-800/80 px-3')
  .replace('onClick={toggleLandscapeFullscreen}', 'onClick={toggleFullscreen}')
  .replace('flex flex-col items-center justify-safe-center overflow-y-auto', 'flex flex-col items-center justify-center overflow-y-auto')
  .replace('className="absolute inset-0 w-full h-full pointer-events-none select-none overflow-hidden bg-black"', 'className="lecture-player__embed absolute inset-0 pointer-events-none select-none bg-black"');
fs.writeFileSync(file, source.replaceAll('\n', eol));
