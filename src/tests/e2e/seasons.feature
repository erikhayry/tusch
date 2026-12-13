Feature: Seasons and times of day in my language

  @REQ-495-1
  Scenario: A panel's scene shows its time of day and season as words
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel
    Then its scene shows "Time of Day: Morning" and "Season: Spring"

  @REQ-495-2
  Scenario: A panel's scene shows its time of day and season in Swedish
    Given I made a comic from the article "https://example.com/article"
    And I chose Swedish
    When I open its first panel
    Then its scene shows "Tid på dygnet: Morgon" and "Årstid: Vår"

  @REQ-495-3
  Scenario: An imported comic's setting shows every season and time of day in Swedish
    Given I have a Tusch comic file whose setting has every season and every time of day
    And I chose Swedish
    When I import that file from my library
    Then its "Tid och plats" shows the seasons "Vår", "Sommar", "Höst" and "Vinter" under "Årstider"
    And the times "Gryning", "Morgon", "Mitt på dagen", "Eftermiddag", "Skymning" and "Natt" under "Tid på dygnet"
