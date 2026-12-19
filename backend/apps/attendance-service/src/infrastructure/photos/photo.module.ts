import { Injectable, Module, OnModuleInit } from '@nestjs/common';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

@Injectable()
export class PhotoStore implements OnModuleInit {
  private readonly root = resolve(process.env.PHOTO_DIR ?? 'uploads');
  async onModuleInit() { await mkdir(this.root, { recursive: true }); }
  put(key: string, content: Buffer) { return writeFile(resolve(this.root, key), content, { flag: 'wx' }); }
  get(key: string) { return readFile(resolve(this.root, key)); }
  remove(key: string) { return unlink(resolve(this.root, key)); }
}

@Module({ providers: [PhotoStore], exports: [PhotoStore] })
export class PhotoModule {}
