import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useNavigate, useState } from "../router";

export default function ServerList({ servers: propServers, onCreate }) {
  const { servers, selectServer, handleCreateServer } = useApp();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const displayServers = propServers || servers;

  return (
    <aside className="w-16 lg:w-60 flex-shrink-0 border-r border-slate-800 bg-discord-sidebar flex flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          className="flex items-center gap-2 group"
        >
          <div className="w-8 h-8 rounded-full bg-bee-500 flex items-center justify-center text-white font-bold text-lg group-hover:scale-110 transition-transform">B</div>
          <span className="text-xl font-bold font-bee hidden lg:block text-bee-400 group-hover:text-bee-300">BeeHex</span>
        </a>
        <button
          className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          onClick={() => onCreate()}
          title="Add a server"
        >
          +
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {displayServers.map((server) => (
          <button
            key={server.id}
            onClick={() => selectServer(server.id)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-slate-800/50"
          >
            <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold">
              {server.name.charAt(0).toUpperCase()}
            </div>
            <span className="truncate">{server.name}</span>
          </button>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-slate-800">
        <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-2">DIRECT MESSAGES</p>
        <div className="space-y-1" id="dm-list">
          {/* DMs injected by DMList when in DM mode; kept here for structure */}
        </div>
      </div>
    </aside>
  );
}
