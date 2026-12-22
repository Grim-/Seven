/** Every game signal, declared one per file in a folder named for what emits it. Loading this registers them all. */
import.meta.glob('./*/On*.ts', { eager: true })
