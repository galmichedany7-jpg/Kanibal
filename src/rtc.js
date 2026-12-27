// Chat vocal de proximité en multijoueur : chaque joueur est relié directement aux autres (WebRTC, « maillage »,
// 6 joueurs au plus). Le serveur ne fait que passer les messages de mise en relation (offre, réponse, candidats).
// Le son reçu passe par proximity.js : joué en 3D depuis la tête du personnage, portée selon le volume de sa voix,
// étouffé derrière les murs. Le micro n'est envoyé que quand on parle (jauge de voix > 0) : moins de bruit de fond.
// Réseaux stricts : il faut un serveur TURN (variable ICE_SERVERS du serveur, voir MULTIJOUEUR.md).

export function createVoiceNet({ net, voice, proximity, remotes, player }) {
  const pcs = new Map();   // id → { pc, tr }
  const me = net.me.id;
  const ice = net.iceServers?.length ? net.iceServers : [{ urls: 'stun:stun.l.google.com:19302' }];
  let src = null, track = null, hang = 0;

  // une copie de la piste du micro : on peut la couper sans couper la jauge de voix (qui lit l'original)
  const localTrack = () => {
    const t = voice.stream?.getAudioTracks?.()[0] || null;
    if (t && t !== src) { src = t; track?.stop(); track = t.clone(); for (const p of pcs.values()) p.tr?.sender.replaceTrack(track).catch(() => {}); }
    return track;
  };

  function peer(id) {
    if (pcs.has(id)) return pcs.get(id);
    const pc = new RTCPeerConnection({ iceServers: ice });
    const p = { pc, tr: null, makingOffer: false, polite: me > id };
    pcs.set(id, p);
    pc.onicecandidate = (e) => { if (e.candidate) net.send({ t: 'rtc', to: id, data: { cand: e.candidate } }); };
    pc.ontrack = (e) => {
      const r = remotes.get(id); if (!r) return;
      const stream = e.streams[0] || new MediaStream([e.track]);
      proximity.addPeer(id, stream, {
        name: r.name,
        pos: () => r.head,
        range: () => (r.gone ? 0 : r.voice.range),
        level: () => r.voice.level,
        muted: () => r.voice.mute || r.gone,
      });
    };
    pc.onnegotiationneeded = async () => {
      try { p.makingOffer = true; await pc.setLocalDescription(); net.send({ t: 'rtc', to: id, data: { desc: pc.localDescription } }); }
      catch (e) { console.warn('[voix] offre', e); } finally { p.makingOffer = false; }
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') pc.restartIce?.(); };
    return p;
  }
  // le plus petit identifiant ouvre la connexion (l'autre attend son offre)
  function open(id) {
    const p = peer(id);
    if (!p.tr) { p.tr = p.pc.addTransceiver('audio', { direction: 'sendrecv' }); const t = localTrack(); if (t) p.tr.sender.replaceTrack(t).catch(() => {}); }
  }
  // négociation « parfaite » (recommandation W3C) : pas de blocage si les deux offrent en même temps
  const off = net.on('rtc', async (m) => {
    const id = m.from, d = m.data || {};
    if (!remotes.get(id)) return;
    const p = peer(id), pc = p.pc;
    try {
      if (d.desc) {
        const collision = d.desc.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
        if (collision && !p.polite) return;
        await pc.setRemoteDescription(d.desc);
        if (d.desc.type === 'offer') {
          if (!p.tr) { p.tr = pc.getTransceivers().find((x) => x.receiver.track?.kind === 'audio') || pc.addTransceiver('audio', { direction: 'sendrecv' }); }
          p.tr.direction = 'sendrecv';
          const t = localTrack(); if (t) await p.tr.sender.replaceTrack(t);
          await pc.setLocalDescription();
          net.send({ t: 'rtc', to: id, data: { desc: pc.localDescription } });
        }
      } else if (d.cand) {
        try { await pc.addIceCandidate(d.cand); } catch (e) { if (!p.ignore) console.warn('[voix] candidat', e.message); }
      }
    } catch (e) { console.warn('[voix]', e.message); }
  });
  for (const r of remotes.list) if (me < r.id) open(r.id);

  return {
    // à chaque image : micro coupé quand on ne parle pas (avec une petite traîne pour ne pas manger la fin des mots)
    update(dt) {
      const t = localTrack();
      if (!t) return;
      if ((player.voice?.range || 0) > 0) hang = 0.5; else hang -= dt;
      if (voice.echo) hang = 0;   // ce que capte le micro n'est que l'écho de nos enceintes
      t.enabled = hang > 0;
    },
    drop(id) { const p = pcs.get(id); if (p) { p.pc.close(); pcs.delete(id); proximity.removePeer(id); } },
    dispose() { off(); track?.stop(); for (const [id, p] of pcs) { p.pc.close(); proximity.removePeer(id); } pcs.clear(); },
    get peers() { return pcs; },
  };
}
