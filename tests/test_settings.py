import json

import settings


def test_settings_defaults(tmp_path):
    cfg = settings.load(tmp_path / 's.json')
    assert cfg['lang'] == 'pt'
    assert cfg['steps']['top'] == 'manual'
    assert next(r for r in cfg['rules'] if 'Dismissed' in r['re'])['action'] == 'stop'
    assert all(v == 'auto' for k, v in cfg['steps'].items() if k != 'top')


def test_settings_bad_file(tmp_path):
    f = tmp_path / 's.json'
    f.write_text('{bad', encoding='utf-8')
    assert settings.load(f) == settings.DEFAULT
    assert (tmp_path / 's.json.bak').exists()


def test_settings_missing_keys_filled(tmp_path):
    f = tmp_path / 's.json'
    f.write_text(json.dumps({'lang': 'zh', 'steps': {'fill': 'manual'}}), encoding='utf-8')
    cfg = settings.load(f)
    assert cfg['lang'] == 'zh' and cfg['steps']['fill'] == 'manual' and cfg['steps']['tick'] == 'auto'
    assert cfg['rules'] == settings.DEFAULT['rules']


def test_save_roundtrip_forces_top_manual(tmp_path):
    f = tmp_path / 's.json'
    cfg = settings.load(f)
    cfg['steps']['top'] = 'auto'
    settings.save(cfg, f)
    assert settings.load(f)['steps']['top'] == 'manual'


def test_export_import_rules(tmp_path):
    cfg = settings.load(tmp_path / 's.json')
    settings.export_rules(cfg, tmp_path / 'r.json')
    assert settings.import_rules(tmp_path / 'r.json') == cfg['rules']


def test_validate(tmp_path):
    cfg = settings.load(tmp_path / 's.json')
    assert settings.validate(cfg) == []
    cfg['rules'].append({'re': '(', 'action': 'yes', 'zh': 'x', 'pt': 'x'})
    cfg['rules'].append({'re': 'ok', 'action': '', 'zh': 'y', 'pt': 'y'})
    errs = settings.validate(cfg)
    assert len(errs) == 2 and str(len(cfg['rules']) - 1) in errs[0]
