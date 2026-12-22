#property strict
#property version   "1.00"
#property description "Visual reconstruction of the supplied XAUUSD M1 trade sequence."

// The recording contains no source code or strategy settings. The signal below is
// an explicit approximation: M1 EMA trend plus a confirmed pullback candle.
// The visible trade management is represented with a protective stop, a tight
// profit lock/trail, and an opposite stop order on hedging accounts.

input ulong  InpMagicNumber             = 26121101;
input double InpFixedLots               = 0.05;
input int    InpFastEMAPeriod            = 3;
input int    InpSlowEMAPeriod            = 8;
input int    InpRSIPeriod                = 5;
input double InpInitialStopPrice        = 0.80; // XAUUSD price units
input double InpTrailActivationPrice    = 0.10;
input double InpLockedProfitPrice       = 0.08;
input double InpTrailDistancePrice      = 0.06;
input double InpMaxSpreadPrice          = 0.35; // XAUUSD price units; 0 disables
input double InpDailyLossLimitPct       = 3.0;  // 0 disables the daily loss lock
input int    InpMaxEntriesPerDay        = 200;
input int    InpMaxHoldingMinutes       = 15;   // 0 disables time-based exit
input int    InpEntryCooldownSeconds    = 2;
input bool   InpOnlyNewBarEntries       = false;
input int    InpDeviationPoints         = 20;
input bool   InpUseReverseStopOnHedging = true;
input double InpTargetProfitFactor      = 2.05;
input int    InpMinTradesForTargetPF    = 100;

struct OwnedPosition
  {
   ulong ticket;
   ENUM_POSITION_TYPE side;
   double volume;
   double open_price;
   double stop_loss;
   double take_profit;
   datetime opened_at;
  };

int      g_fast_handle = INVALID_HANDLE;
int      g_slow_handle = INVALID_HANDLE;
int      g_rsi_handle  = INVALID_HANDLE;
datetime g_last_bar    = 0;
datetime g_last_entry_time = 0;
string   g_symbol      = "";

double NormalizePrice(const double price)
  {
   double tick_size = SymbolInfoDouble(g_symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tick_size <= 0.0)
      tick_size = SymbolInfoDouble(g_symbol, SYMBOL_POINT);
   int digits = (int)SymbolInfoInteger(g_symbol, SYMBOL_DIGITS);
   return NormalizeDouble(MathRound(price / tick_size) * tick_size, digits);
  }

double MinimumStopDistance()
  {
   double point = SymbolInfoDouble(g_symbol, SYMBOL_POINT);
   double tick_size = SymbolInfoDouble(g_symbol, SYMBOL_TRADE_TICK_SIZE);
   long stop_points = SymbolInfoInteger(g_symbol, SYMBOL_TRADE_STOPS_LEVEL);
   long freeze_points = SymbolInfoInteger(g_symbol, SYMBOL_TRADE_FREEZE_LEVEL);
   double level = (double)MathMax(stop_points, freeze_points) * point;
   if(tick_size > 0.0)
      level += tick_size;
   return level;
  }

double NormalizeVolume(const double requested)
  {
   double minimum = SymbolInfoDouble(g_symbol, SYMBOL_VOLUME_MIN);
   double maximum = SymbolInfoDouble(g_symbol, SYMBOL_VOLUME_MAX);
   double step = SymbolInfoDouble(g_symbol, SYMBOL_VOLUME_STEP);
   if(step <= 0.0 || requested < minimum)
      return 0.0;
   double capped = MathMin(requested, maximum);
   double normalized = minimum + MathFloor((capped - minimum + 1e-10) / step) * step;
   return NormalizeDouble(normalized, 8);
  }

ENUM_ORDER_TYPE_FILLING MarketFillingMode()
  {
   long flags = SymbolInfoInteger(g_symbol, SYMBOL_FILLING_MODE);
   if((flags & SYMBOL_FILLING_FOK) == SYMBOL_FILLING_FOK)
      return ORDER_FILLING_FOK;
   if((flags & SYMBOL_FILLING_IOC) == SYMBOL_FILLING_IOC)
      return ORDER_FILLING_IOC;
   return ORDER_FILLING_RETURN;
  }

bool TradeRetcodeSucceeded(const uint retcode)
  {
   return retcode == TRADE_RETCODE_DONE ||
          retcode == TRADE_RETCODE_DONE_PARTIAL ||
          retcode == TRADE_RETCODE_PLACED;
  }

void LogTradeFailure(const string operation, const MqlTradeResult &result)
  {
   PrintFormat("%s failed: retcode=%u, comment=%s", operation, result.retcode, result.comment);
  }

int CollectOwnedPositions(OwnedPosition &positions[])
  {
   ArrayResize(positions, 0);
   for(int i = 0; i < PositionsTotal(); ++i)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket))
         continue;
      if(PositionGetString(POSITION_SYMBOL) != g_symbol ||
         (ulong)PositionGetInteger(POSITION_MAGIC) != InpMagicNumber)
         continue;

      int index = ArraySize(positions);
      if(ArrayResize(positions, index + 1) != index + 1)
         continue;
      positions[index].ticket      = ticket;
      positions[index].side        = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);
      positions[index].volume      = PositionGetDouble(POSITION_VOLUME);
      positions[index].open_price  = PositionGetDouble(POSITION_PRICE_OPEN);
      positions[index].stop_loss   = PositionGetDouble(POSITION_SL);
      positions[index].take_profit = PositionGetDouble(POSITION_TP);
      positions[index].opened_at   = (datetime)PositionGetInteger(POSITION_TIME);
     }
   return ArraySize(positions);
  }

bool ClosePosition(const ulong ticket)
  {
   if(!PositionSelectByTicket(ticket))
      return true;

   string symbol = PositionGetString(POSITION_SYMBOL);
   ENUM_POSITION_TYPE side = (ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE);
   double volume = PositionGetDouble(POSITION_VOLUME);
   MqlTick tick;
   if(!SymbolInfoTick(symbol, tick))
      return false;

   MqlTradeRequest request = {};
   MqlTradeResult result = {};
   request.action       = TRADE_ACTION_DEAL;
   request.position     = ticket;
   request.symbol       = symbol;
   request.magic        = InpMagicNumber;
   request.volume       = volume;
   request.type         = side == POSITION_TYPE_BUY ? ORDER_TYPE_SELL : ORDER_TYPE_BUY;
   request.price        = side == POSITION_TYPE_BUY ? tick.bid : tick.ask;
   request.deviation    = InpDeviationPoints;
   request.type_filling = MarketFillingMode();
   request.comment      = "Visual rebuild close";

   if(!OrderSend(request, result) || !TradeRetcodeSucceeded(result.retcode))
     {
      LogTradeFailure("Position close", result);
      return false;
     }
   return true;
  }

bool DeleteOrder(const ulong ticket)
  {
   MqlTradeRequest request = {};
   MqlTradeResult result = {};
   request.action = TRADE_ACTION_REMOVE;
   request.order  = ticket;
   request.symbol = g_symbol;
   request.magic  = InpMagicNumber;
   if(!OrderSend(request, result) || !TradeRetcodeSucceeded(result.retcode))
     {
      LogTradeFailure("Pending order delete", result);
      return false;
     }
   return true;
  }

void DeleteOwnedOrders()
  {
   for(int i = OrdersTotal() - 1; i >= 0; --i)
     {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0)
         continue;
      if(OrderGetString(ORDER_SYMBOL) == g_symbol &&
         (ulong)OrderGetInteger(ORDER_MAGIC) == InpMagicNumber)
         DeleteOrder(ticket);
     }
  }

bool ModifyPositionStop(const ulong ticket, const double new_stop, const double take_profit)
  {
   MqlTradeRequest request = {};
   MqlTradeResult result = {};
   request.action   = TRADE_ACTION_SLTP;
   request.position = ticket;
   request.symbol   = g_symbol;
   request.magic    = InpMagicNumber;
   request.sl       = new_stop;
   request.tp       = take_profit;
   if(!OrderSend(request, result) || !TradeRetcodeSucceeded(result.retcode))
     {
      LogTradeFailure("Position stop update", result);
      return false;
     }
   return true;
  }

bool UpdateReverseOrder(const OwnedPosition &position, const double stop_price)
  {
   if(!InpUseReverseStopOnHedging ||
      AccountInfoInteger(ACCOUNT_MARGIN_MODE) != ACCOUNT_MARGIN_MODE_RETAIL_HEDGING)
      return false;

   MqlTick tick;
   if(!SymbolInfoTick(g_symbol, tick))
      return false;

   ENUM_ORDER_TYPE reverse_type = position.side == POSITION_TYPE_BUY ? ORDER_TYPE_SELL_STOP : ORDER_TYPE_BUY_STOP;
   double min_distance = MinimumStopDistance();
   if(reverse_type == ORDER_TYPE_BUY_STOP && stop_price <= tick.ask + min_distance)
      return false;
   if(reverse_type == ORDER_TYPE_SELL_STOP && stop_price >= tick.bid - min_distance)
      return false;

   ulong matching_ticket = 0;
   double matching_price = 0.0;
   for(int i = OrdersTotal() - 1; i >= 0; --i)
     {
      ulong ticket = OrderGetTicket(i);
      if(ticket == 0 || OrderGetString(ORDER_SYMBOL) != g_symbol ||
         (ulong)OrderGetInteger(ORDER_MAGIC) != InpMagicNumber)
         continue;
      ENUM_ORDER_TYPE type = (ENUM_ORDER_TYPE)OrderGetInteger(ORDER_TYPE);
      if(type == reverse_type && matching_ticket == 0)
        {
         matching_ticket = ticket;
         matching_price = OrderGetDouble(ORDER_PRICE_OPEN);
        }
      else
         DeleteOrder(ticket);
     }

   double target_price = NormalizePrice(stop_price);
   double tick_size = SymbolInfoDouble(g_symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tick_size <= 0.0)
      tick_size = SymbolInfoDouble(g_symbol, SYMBOL_POINT);
   if(matching_ticket != 0 && MathAbs(matching_price - target_price) < MathMax(tick_size, 0.05))
      return true;

   if(matching_ticket != 0 && !DeleteOrder(matching_ticket))
      return false;

   double reverse_sl = reverse_type == ORDER_TYPE_BUY_STOP
                       ? target_price - InpInitialStopPrice
                       : target_price + InpInitialStopPrice;
   reverse_sl = NormalizePrice(reverse_sl);

   MqlTradeRequest request = {};
   MqlTradeResult result = {};
   request.action       = TRADE_ACTION_PENDING;
   request.symbol       = g_symbol;
   request.magic        = InpMagicNumber;
   request.volume       = NormalizeVolume(position.volume);
   request.type         = reverse_type;
   request.price        = target_price;
   request.sl           = reverse_sl;
   request.tp           = 0.0;
   request.type_time    = ORDER_TIME_GTC;
   request.type_filling = ORDER_FILLING_RETURN;
   request.comment      = "Visual rebuild reverse";

   if(request.volume <= 0.0 || !OrderSend(request, result) || !TradeRetcodeSucceeded(result.retcode))
     {
      LogTradeFailure("Reverse stop placement", result);
      return false;
     }
   return true;
  }

bool ManageTrailingStop(OwnedPosition &position)
  {
   MqlTick tick;
   if(!SymbolInfoTick(g_symbol, tick))
      return false;

   double favorable = position.side == POSITION_TYPE_BUY
                      ? tick.bid - position.open_price
                      : position.open_price - tick.ask;
   if(favorable < InpTrailActivationPrice)
      return false;

   double min_distance = MinimumStopDistance();
   double proposed = 0.0;
   if(position.side == POSITION_TYPE_BUY)
     {
      proposed = MathMax(position.open_price + InpLockedProfitPrice,
                         tick.bid - InpTrailDistancePrice);
      proposed = NormalizePrice(proposed);
      if(proposed >= tick.bid - min_distance)
         return false;
      if(position.stop_loss > 0.0 && proposed <= position.stop_loss)
         return false;
     }
   else
     {
      proposed = MathMin(position.open_price - InpLockedProfitPrice,
                         tick.ask + InpTrailDistancePrice);
      proposed = NormalizePrice(proposed);
      if(proposed <= tick.ask + min_distance)
         return false;
      if(position.stop_loss > 0.0 && proposed >= position.stop_loss)
         return false;
     }

   if(!ModifyPositionStop(position.ticket, proposed, position.take_profit))
      return false;
   position.stop_loss = proposed;
   return true;
  }

bool OpenMarketPosition(const int direction)
  {
   MqlTick tick;
   if(!SymbolInfoTick(g_symbol, tick))
      return false;

   double spread = tick.ask - tick.bid;
   if(InpMaxSpreadPrice > 0.0 && spread > InpMaxSpreadPrice)
      return false;

   double volume = NormalizeVolume(InpFixedLots);
   if(volume <= 0.0)
     {
      Print("Configured lot size is below the broker's minimum volume or invalid.");
      return false;
     }

   double min_distance = MinimumStopDistance() + spread;
   double stop_distance = MathMax(InpInitialStopPrice, min_distance);
   double price = direction > 0 ? tick.ask : tick.bid;
   double sl = direction > 0 ? price - stop_distance : price + stop_distance;
   sl = NormalizePrice(sl);

   MqlTradeRequest request = {};
   MqlTradeResult result = {};
   request.action       = TRADE_ACTION_DEAL;
   request.symbol       = g_symbol;
   request.magic        = InpMagicNumber;
   request.volume       = volume;
   request.type         = direction > 0 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   request.price        = price;
   request.sl           = sl;
   request.tp           = 0.0; // visible profits vary; the trailing stop manages exits
   request.deviation    = InpDeviationPoints;
   request.type_filling = MarketFillingMode();
   request.comment      = "Visual rebuild entry";

   if(!OrderSend(request, result) || !TradeRetcodeSucceeded(result.retcode))
     {
      LogTradeFailure("Market entry", result);
      return false;
     }
   g_last_entry_time = TimeCurrent();
   return true;
  }

bool IsNewBar()
  {
   datetime bar_time = iTime(g_symbol, PERIOD_M1, 0);
   if(bar_time <= 0 || bar_time == g_last_bar)
      return false;
   g_last_bar = bar_time;
   return true;
  }

int EntrySignal()
  {
   if(Bars(g_symbol, PERIOD_M1) < InpSlowEMAPeriod + 5)
      return 0;

   double fast[1], slow[1], rsi[1];
   if(CopyBuffer(g_fast_handle, 0, 1, 1, fast) != 1 ||
      CopyBuffer(g_slow_handle, 0, 1, 1, slow) != 1 ||
      CopyBuffer(g_rsi_handle, 0, 1, 1, rsi) != 1)
      return 0;

   double open1  = iOpen(g_symbol, PERIOD_M1, 1);
   double high1  = iHigh(g_symbol, PERIOD_M1, 1);
   double low1   = iLow(g_symbol, PERIOD_M1, 1);
   double close1 = iClose(g_symbol, PERIOD_M1, 1);
   if(open1 <= 0.0 || high1 <= 0.0 || low1 <= 0.0 || close1 <= 0.0)
      return 0;

   bool bullish_pullback = fast[0] > slow[0] && close1 > open1 && close1 > fast[0] &&
                           low1 <= fast[0] + 0.35 && rsi[0] >= 45.0 && rsi[0] <= 82.0;
   bool bearish_pullback = fast[0] < slow[0] && close1 < open1 && close1 < fast[0] &&
                           high1 >= fast[0] - 0.35 && rsi[0] <= 55.0 && rsi[0] >= 18.0;
   if(bullish_pullback)
      return 1;
   if(bearish_pullback)
      return -1;
   return 0;
  }

datetime ServerDayStart()
  {
   MqlDateTime date_parts;
   TimeToStruct(TimeCurrent(), date_parts);
   date_parts.hour = 0;
   date_parts.min = 0;
   date_parts.sec = 0;
   return StructToTime(date_parts);
  }

void GetTodayStats(double &closed_pnl, int &entries)
  {
   closed_pnl = 0.0;
   entries = 0;
   datetime start = ServerDayStart();
   if(!HistorySelect(start, TimeCurrent()))
      return;

   for(int i = 0; i < HistoryDealsTotal(); ++i)
     {
      ulong deal = HistoryDealGetTicket(i);
      if(deal == 0 || HistoryDealGetString(deal, DEAL_SYMBOL) != g_symbol ||
         (ulong)HistoryDealGetInteger(deal, DEAL_MAGIC) != InpMagicNumber)
         continue;
      closed_pnl += HistoryDealGetDouble(deal, DEAL_PROFIT) +
                    HistoryDealGetDouble(deal, DEAL_SWAP) +
                    HistoryDealGetDouble(deal, DEAL_COMMISSION) +
                    HistoryDealGetDouble(deal, DEAL_FEE);
      long entry = HistoryDealGetInteger(deal, DEAL_ENTRY);
      if(entry == DEAL_ENTRY_IN || entry == DEAL_ENTRY_INOUT)
         entries++;
     }
  }

double TodayFloatingPnl()
  {
   double floating = 0.0;
   for(int i = 0; i < PositionsTotal(); ++i)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket))
         continue;
      if(PositionGetString(POSITION_SYMBOL) == g_symbol &&
         (ulong)PositionGetInteger(POSITION_MAGIC) == InpMagicNumber)
         floating += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
     }
   return floating;
  }

string DailyLockKey()
  {
   return StringFormat("GM1_LOCK_%I64u_%s", InpMagicNumber, g_symbol);
  }

bool DailyLossLocked()
  {
   datetime day_start = ServerDayStart();
   string key = DailyLockKey();
   if(GlobalVariableCheck(key) && (datetime)GlobalVariableGet(key) == day_start)
      return true;
   if(InpDailyLossLimitPct <= 0.0)
      return false;

   double closed_pnl = 0.0;
   int entries = 0;
   GetTodayStats(closed_pnl, entries);
   double start_balance = AccountInfoDouble(ACCOUNT_BALANCE) - closed_pnl;
   if(start_balance <= 0.0)
      return false;
   double daily_net = closed_pnl + TodayFloatingPnl();
   if(daily_net <= -(start_balance * InpDailyLossLimitPct / 100.0))
     {
      GlobalVariableSet(key, (double)day_start);
      PrintFormat("Daily loss lock activated at %.2f%%; EA entries stopped until next broker day.",
                  100.0 * daily_net / start_balance);
      return true;
     }
   return false;
  }

void CloseAllOwnedPositions()
  {
   OwnedPosition positions[];
   int count = CollectOwnedPositions(positions);
   for(int i = count - 1; i >= 0; --i)
      ClosePosition(positions[i].ticket);
  }

void ManagePositions(const bool allow_reverse)
  {
   OwnedPosition positions[];
   int count = CollectOwnedPositions(positions);
   if(count == 0)
     {
      DeleteOwnedOrders();
      return;
     }

   // If a reverse stop opens before the old stop is processed, keep the newest
   // position and close the older leg so the EA does not accumulate a hedge grid.
   int newest = 0;
   for(int i = 1; i < count; ++i)
      if(positions[i].opened_at > positions[newest].opened_at ||
         (positions[i].opened_at == positions[newest].opened_at && positions[i].ticket > positions[newest].ticket))
         newest = i;
   for(int i = 0; i < count; ++i)
      if(i != newest)
         ClosePosition(positions[i].ticket);

   OwnedPosition current = positions[newest];
   if(InpMaxHoldingMinutes > 0 && TimeCurrent() - current.opened_at >= InpMaxHoldingMinutes * 60)
     {
      ClosePosition(current.ticket);
      DeleteOwnedOrders();
      return;
     }

   ManageTrailingStop(current);
   if(allow_reverse && current.stop_loss > 0.0)
      UpdateReverseOrder(current, current.stop_loss);
   else
      DeleteOwnedOrders();
  }

int OnInit()
  {
   g_symbol = _Symbol;
   if(_Period != PERIOD_M1)
     {
      Print("Attach this reconstruction to an M1 chart.");
      return INIT_FAILED;
     }
   if(InpFastEMAPeriod < 2 || InpSlowEMAPeriod <= InpFastEMAPeriod || InpRSIPeriod < 2 ||
      InpFixedLots <= 0.0 || InpInitialStopPrice <= 0.0 || InpTrailActivationPrice < 0.0 ||
      InpLockedProfitPrice < 0.0 || InpTrailDistancePrice <= 0.0)
      return INIT_PARAMETERS_INCORRECT;

   g_fast_handle = iMA(g_symbol, PERIOD_M1, InpFastEMAPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_slow_handle = iMA(g_symbol, PERIOD_M1, InpSlowEMAPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_rsi_handle  = iRSI(g_symbol, PERIOD_M1, InpRSIPeriod, PRICE_CLOSE);
   if(g_fast_handle == INVALID_HANDLE || g_slow_handle == INVALID_HANDLE || g_rsi_handle == INVALID_HANDLE)
     {
      Print("Could not create the M1 indicator handles.");
      return INIT_FAILED;
     }
   g_last_bar = iTime(g_symbol, PERIOD_M1, 0);
   PrintFormat("Visual reconstruction ready on %s M1. Fixed lots=%.2f; target tester PF=%.2f.",
               g_symbol, InpFixedLots, InpTargetProfitFactor);
   return INIT_SUCCEEDED;
  }

void OnDeinit(const int reason)
  {
   if(g_fast_handle != INVALID_HANDLE)
      IndicatorRelease(g_fast_handle);
   if(g_slow_handle != INVALID_HANDLE)
      IndicatorRelease(g_slow_handle);
   if(g_rsi_handle != INVALID_HANDLE)
      IndicatorRelease(g_rsi_handle);
  }

void OnTick()
  {
   if(DailyLossLocked())
     {
      CloseAllOwnedPositions();
      DeleteOwnedOrders();
      return;
     }

   double closed_pnl = 0.0;
   int entries_today = 0;
   GetTodayStats(closed_pnl, entries_today);
   bool entry_limit_reached = InpMaxEntriesPerDay > 0 && entries_today >= InpMaxEntriesPerDay;

   OwnedPosition positions[];
   int count = CollectOwnedPositions(positions);
   if(count > 0)
     {
      ManagePositions(!entry_limit_reached);
      return;
     }

   DeleteOwnedOrders();
   if(entry_limit_reached)
      return;
   if(InpOnlyNewBarEntries && !IsNewBar())
      return;
   if(InpEntryCooldownSeconds > 0 && g_last_entry_time > 0 &&
      TimeCurrent() - g_last_entry_time < InpEntryCooldownSeconds)
      return;

   MqlTick tick;
   if(!SymbolInfoTick(g_symbol, tick))
      return;
   if(InpMaxSpreadPrice > 0.0 && tick.ask - tick.bid > InpMaxSpreadPrice)
      return;
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) || !MQLInfoInteger(MQL_TRADE_ALLOWED))
      return;

   int signal = EntrySignal();
   if(signal != 0)
      OpenMarketPosition(signal);
  }

double OnTester()
  {
   double trades = TesterStatistics(STAT_TRADES);
   double pf = TesterStatistics(STAT_PROFIT_FACTOR);
   if(trades < InpMinTradesForTargetPF || pf < InpTargetProfitFactor)
      return 0.0;
   return pf;
  }
