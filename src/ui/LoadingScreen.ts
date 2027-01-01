const MEGABYTE = 1024 * 1024;

export class LoadingScreen {
  private readonly box = document.createElement("div");
  private readonly label = document.createElement("p");
  private readonly bar = document.createElement("progress");

  constructor(private readonly parent: HTMLElement) {
    this.box.className = "loading";
    this.box.append(this.label, this.bar);
  }

  show(loaded: number, total: number): void {
    if (!this.box.isConnected) this.parent.append(this.box);
    const size = (bytes: number): string => (bytes / MEGABYTE).toLocaleString("ru", { maximumFractionDigits: 1 });
    this.label.textContent = `Скачиваю обновление: ${size(loaded)} из ${size(total)} МБ`;
    this.bar.max = total;
    this.bar.value = loaded;
  }

  hide(): void {
    this.box.remove();
  }
}

export function showUpdateNotice(parent: HTMLElement): void {
  const notice = document.createElement("p");
  notice.className = "notice";
  notice.textContent = "Вышло обновление, оно уже скачано. Нажми F5, чтобы включить.";
  parent.append(notice);
}
