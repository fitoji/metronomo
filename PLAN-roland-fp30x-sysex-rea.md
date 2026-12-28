# Nota futura: Ingeniería inversa SysEx del Roland FP-30X con REA

Idea para una futura iteración cuando se quiera ir más allá del MIDI estándar (`sysex: false`) y controlar funciones propietarias del **Roland FP-30X** (metrónomo interno, *Piano Designer*, *Dual/Split*, sensibilidad de tecla, etc.).

## Objetivo
Obtener el mapa de direcciones **System Exclusive (`F0 41 ... F7`)** y el catálogo completo de tonos internos que Roland no detalla en el manual público *FP-30X MIDI Implementation*.

## Enfoque con REA (`reverse-engineer-anything`)
1. **Objetivo recomendado:** Aportar en local el `.apk` de la app oficial **Roland Piano App** (más directo y legible que el firmware del piano).
2. **Prerrequisitos locales en macOS:**
   - Java + JADX instalados para inspección de APK.
   - Registrar el servidor MCP de REA (`rea-agents`) o usar su CLI con el `.apk` local.
3. **Qué buscar:**
   - Tablas de tonos internos (`MSB / LSB / PC` completos por categoría).
   - Cabecera SysEx del modelo (`41 <devId> <modelId> 12 <addr> <data> <checksum> F7`) y direcciones de metrónomo, brillo, *Ambience* y *Piano Designer*.
4. **Cambio requerido en la app:**
   - Solicitar `navigator.requestMIDIAccess({ sysex: true })` únicamente bajo activación explícita del usuario (modo avanzado Roland SysEx).
   - Implementar cálculo de checksum Roland (`128 - (sum(addr + data) % 128) & 0x7f`) en `src/lib/midiOut.ts` con tests unitarios.
