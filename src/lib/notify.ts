// Pengiriman email tiket di latar belakang (dipanggil lewat after() dari route handler). Fungsi di sini tidak pernah
// melempar: hasil berhasil/gagal dicatat di Log sumber Email.
import { exec } from './db';
import { TICKET_STATUS } from './config';
import { logEvent } from './log';
import { sendMail, ticketNewTeamMail, ticketReceivedMail, ticketReplyTeamMail, ticketStatusMail, type ReplyMailData, type StatusMailData, type TeamMailData, type TicketMailData } from './mail';

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Email nomor tiket ke pelapor. Berhasil = tickets.mail_sent_at diisi. */
export async function sendTicketMail(ticketId: number, to: string, data: TicketMailData): Promise<void> {
  try {
    await sendMail(await ticketReceivedMail(to, data));
    await exec('UPDATE tickets SET mail_sent_at = localtimestamp(0) WHERE id = ?', [ticketId]);
    await logEvent('info', 'email', 'Nomor tiket ' + data.code + ' dikirim ke ' + to, '', { actor: to });
  } catch (e) {
    await logEvent('error', 'email', 'Gagal mengirim nomor tiket ' + data.code + ' ke ' + to, why(e), { actor: to });
  }
}

/** Pemberitahuan tiket baru ke Tim IT (satu email ke semua penerima). */
export async function sendTeamMail(to: string[], data: TeamMailData): Promise<void> {
  const list = to.join(', ');
  try {
    await sendMail(await ticketNewTeamMail(to, data));
    await logEvent('info', 'email', 'Pemberitahuan tiket baru ' + data.code + ' dikirim ke Tim IT (' + to.length + ' penerima)', list);
  } catch (e) {
    await logEvent('error', 'email', 'Gagal mengirim pemberitahuan tiket baru ' + data.code + ' ke Tim IT', why(e) + '\nPenerima: ' + list);
  }
}

/** Email perubahan status ke pelapor. */
export async function sendStatusMail(to: string, data: StatusMailData, replyTo?: string): Promise<void> {
  const label = TICKET_STATUS[data.status]?.[0] ?? data.status;
  try {
    await sendMail(await ticketStatusMail(to, data, replyTo));
    await logEvent('info', 'email', 'Perubahan status ' + data.code + ' (' + label + ') dikirim ke ' + to, '', { actor: to });
  } catch (e) {
    await logEvent('error', 'email', 'Gagal mengirim perubahan status ' + data.code + ' ke ' + to, why(e), { actor: to });
  }
}

/** Balasan/buka lagi/penilaian pelapor (Tiket Saya) ke petugas atau Tim IT. */
export async function sendReplyMail(to: string[], data: ReplyMailData): Promise<void> {
  const list = to.join(', ');
  try {
    await sendMail(await ticketReplyTeamMail(to, data));
    await logEvent('info', 'email', 'Pemberitahuan ' + data.code + ' (dari pelapor) dikirim ke ' + list, '', { actor: data.email });
  } catch (e) {
    await logEvent('error', 'email', 'Gagal mengirim pemberitahuan ' + data.code + ' (dari pelapor)', why(e) + '\nPenerima: ' + list, { actor: data.email });
  }
}
