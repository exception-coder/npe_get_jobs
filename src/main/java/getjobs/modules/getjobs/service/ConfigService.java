package getjobs.modules.getjobs.service;

import getjobs.infrastructure.persistence.entity.ConfigEntity;

public interface ConfigService {

    ConfigEntity save(ConfigEntity entity);

    ConfigEntity load();

    /**
     * 按平台类型加载配置
     */
    ConfigEntity loadByPlatformType(String platformType);
}
