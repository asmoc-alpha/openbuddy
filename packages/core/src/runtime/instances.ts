import { Context, Service } from "@cordisjs/core";

import {
  listInstanceDirectories,
  readInstanceMeta,
  setInstanceHome,
  writeInstanceMeta,
} from "../node/instance-meta";

/**
 * 实例元数据的操作面:目录清单、读取、写入与首页标记。
 * 状态本身在磁盘(`<dataRoot>/workspaces/<id>/instance.json`),
 * 服务只绑定路径并封装操作。
 */
export class InstancesService extends Service {
  static [Service.provide] = "instances";
  static inject = ["paths"];

  constructor(ctx: Context) {
    super(ctx, "instances", true);
  }


  listDirectories(): string[] {
    return listInstanceDirectories(this.ctx.paths.dataRoot);
  }

  readMeta(directory: string) {
    return readInstanceMeta(directory);
  }

  setHome(id: string, home: boolean): "ok" | "not-found" {
    return setInstanceHome(this.ctx.paths.dataRoot, id, home);
  }

  writeMeta(directory: string, meta: Parameters<typeof writeInstanceMeta>[1]): void {
    writeInstanceMeta(directory, meta);
  }
}

declare module "@cordisjs/core" {
  interface Context {
    instances: InstancesService;
  }
}
