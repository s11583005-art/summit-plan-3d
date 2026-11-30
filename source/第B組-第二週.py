import random

# 1. 初始化遊戲設定
def init_game():
    # 遊戲地圖的特殊格子設定（依據 PDF 地圖編號）
    board_data = {
        "vines": {7: 32, 18: 50, 47: 56, 65: 88},      # 藤蔓：起點 -> 終點（上升）
        "rockfalls": [15, 30, 45, 75, 90],             # 落石：停止一回合
        "animals": [38, 52, 69, 85],                   # 野生動物：退回後方最近的補給站
        "supply_stations": [20, 40, 60, 80]            # 補給站：多骰一顆骰子
    }
    
    # 輸入遊玩人數 (2~4人)
    while True:
        try:
            num_players = int(input("請輸入遊玩人數 (2~4人)："))
            if 2 <= num_players <= 4:
                break
            print("⚠️ 人數必須在 2 到 4 人之間喔！")
        except ValueError:
            print("⚠️ 請輸入有效的數字！")
            
    players = []
    for i in range(num_players):
        name = input(f"請輸入玩家 {i+1} 的名稱：").strip()
        if not name:
            name = f"玩家{i+1}"
        players.append(name)
        
    # 所有玩家從第 1 格出發，暫停狀態預設為 False
    positions = {p: 1 for p in players}
    skip_turn = {p: False for p in players}
    
    return players, positions, skip_turn, board_data


# 2. 擲骰子比大小決定順序（平手自動重骰）
def decide_turn_order(players):
    print("\n--- 擲骰子決定先後順序 ---")
    scores = {}
    
    # 第一輪：所有玩家先擲一次
    for p in players:
        input(f"[{p}] 請按 Enter 擲骰子比大小...")
        roll = roll_dice(2)
        scores[p] = roll
        print(f"🎲 {p} 擲出了 {roll} 點！")
        
    # 檢查是否有平手：只要「不重複的點數數量」小於「玩家人數」，就代表有人同分
    while len(set(scores.values())) < len(players):
        # 找出哪些點數重複出現了
        tie_scores = [s for s in set(scores.values()) if list(scores.values()).count(s) > 1]
        # 找出擲出這些重複點數的玩家名單
        tied_players = [p for p in players if scores[p] in tie_scores]
        
        print(f"\n⚠️ 出現平手！同分的玩家為：{', '.join(tied_players)}，請進行加賽重骰！")
        for p in tied_players:
            input(f"[{p}] 請按 Enter 重新擲骰子...")
            roll = roll_dice(2)
            scores[p] = roll
            print(f"🎲 {p} 重骰出了 {roll} 點！")
            
    # 確認所有人都不同分後，依照點數由大到小排序
    ordered_players = sorted(players, key=lambda x: scores[x], reverse=True)
    print("\n✅ 遊戲順序確定：", " -> ".join(ordered_players))
    return ordered_players


# 3. 擲骰子動作（預設 2 顆，踩到補給站時傳入 1 顆）
def roll_dice(num_dice=2):
    return sum(random.randint(1, 6) for _ in range(num_dice))


# 4. 計算移動後的位置（處理第 100 格超出倒退規則）
def calculate_move(current_pos, steps):
    target = current_pos + steps
    if target > 100:
        overshoot = target - 100
        final_pos = 100 - overshoot
        print(f"  💨 超過終點 100 格！多出 {overshoot} 步，往後退到第 {final_pos} 格。")
        return final_pos
    return target


# 5. 檢查並觸發特殊格子事件（已加入片段1：限制單回合補給站額外擲骰最多 2 次）
def check_special_tile(player_name, position, skip_turn, board_data):
    bonus_count = 0  # 記錄本回合已觸發補給站額外擲骰的次數
    
    # 使用 while 迴圈處理連鎖反應（例如：補給站多骰一次後剛好踩到藤蔓或落石）
    while True:
        # 狀況 A：遇藤蔓（上升）
        if position in board_data["vines"]:
            new_pos = board_data["vines"][position]
            print(f"  🌿 太幸運了！{player_name} 遇到藤蔓，從第 {position} 格攀爬到第 {new_pos} 格！")
            position = new_pos
            continue # 移動到新格子後，繼續檢查新格子是否有事件
            
        # 狀況 B：遇落石（停止一回合）
        elif position in board_data["rockfalls"]:
            print(f"  🪨 糟糕！{player_name} 在第 {position} 格遇到落石，下一回合必須暫停一次！")
            skip_turn[player_name] = True
            break
            
        # 狀況 C：遇野生動物（退回後方最近的補給站）
        elif position in board_data["animals"]:
            # 找出所有小於目前位置的補給站
            past_stations = [s for s in board_data["supply_stations"] if s < position]
            # 若前面有補給站就退回最近的那座，否則退回起點第 1 格
            nearest_station = max(past_stations) if past_stations else 1
            print(f"  🐻 啊！{player_name} 在第 {position} 格遇到野生動物，驚慌退回到最近的補給站（第 {nearest_station} 格）！")
            position = nearest_station
            break # 退回補給站視為避難，不再觸發補給站額外擲骰
            
        # 狀況 D：抵達補給站（多一次擲 1 顆骰子的機會，單回合最多觸發 2 次）
        elif position in board_data["supply_stations"]:
            if bonus_count >= 2:
                print(f"  🏠 {player_name} 抵達第 {position} 格補給站（本回合額外擲骰已達上限 2 次）。")
                break
            
            bonus_count += 1
            print(f"  🏠 {player_name} 抵達第 {position} 格補給站！獲得額外擲 1 顆骰子的機會（第 {bonus_count} 次）！")
            input(f"  [{player_name}] 請按 Enter 擲 1 顆獎勵骰...")
            bonus_steps = roll_dice(1)
            print(f"  🎲 獎勵骰擲出了 {bonus_steps} 點！")
            position = calculate_move(position, bonus_steps)
            print(f"  📍 {player_name} 移動到了第 {position} 格。")
            if position == 100:
                break
            continue # 移動後繼續檢查新格子是否為特殊格
            
        # 狀況 E：普通格子，無事發生
        else:
            break
            
    return position


# 6. 顯示目前所有玩家位置狀態
def display_status(players, positions):
    print("\n" + "="*40)
    status_list = [f"{p}: 第 {positions[p]} 格" for p in players]
    print("📊 目前戰況 ｜ " + " ｜ ".join(status_list))
    print("="*40)


# 7. 判斷是否獲勝（剛好抵達第 100 格）
def check_winner(position):
    return position == 100

# 8. 遊戲主程式流程（已加入片段2：50 回合上限與最高格數裁定）
def main():
    print("🏔️ 歡迎來到《登頂計畫 (Summit Plan)》！🏔️")
    players, positions, skip_turn, board_data = init_game()
    ordered_players = decide_turn_order(players)
    
    winner = None
    round_num = 1
    MAX_ROUNDS = 50  # 設定最大回合數上限，避免後期無限倒退卡關
    
    while not winner and round_num <= MAX_ROUNDS:
        print(f"\n================ 第 {round_num} 大回合 ================")
        for player in ordered_players:
            display_status(ordered_players, positions)
            print(f"\n👉 輪到【{player}】的回合（目前在第 {positions[player]} 格）")
            
            # 檢查是否因落石需要暫停一回合
            if skip_turn[player]:
                print(f"  ⏸️ {player} 因上一回合遇到落石，本回合暫停休息一次！")
                skip_turn[player] = False # 解除暫停狀態
                continue
                
            # 正常擲 2 顆骰子前進
            input(f"  [{player}] 請按 Enter 擲 2 顆骰子...")
            steps = roll_dice(2)
            print(f"  🎲 {player} 擲出了 {steps} 點！")
            
            # 計算基本移動
            new_pos = calculate_move(positions[player], steps)
            print(f"  🚶 {player} 移動到了第 {new_pos} 格。")
            
            # 若還沒直接到終點，檢查特殊格子事件
            if not check_winner(new_pos):
                new_pos = check_special_tile(player, new_pos, skip_turn, board_data)
                
            positions[player] = new_pos
            
            # 檢查最終位置是否抵達第 100 格獲勝
            if check_winner(positions[player]):
                winner = player
                break
                
        round_num += 1
        
    # 若超過最大回合數仍無人剛好踩中 100 格，則由位置最靠前的玩家獲勝
    if not winner:
        winner = max(positions, key=positions.get)
        print(f"\n⏰ 已達最大回合數 {MAX_ROUNDS} 回合！由目前攀登最高（第 {positions[winner]} 格）的【{winner}】獲勝！")
    else:
        print("\n" + "🎉"*15)
        print(f"🏆 恭喜【{winner}】率先登上第 100 格山頂，贏得《登頂計畫》勝利！")
        print("🎉"*15)


# 程式進入點
if __name__ == "__main__":
    main()