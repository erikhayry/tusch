Feature: Seasons and times of day in my language

  @REQ-495-3
  Scenario: An imported comic's setting shows every season and time of day in Swedish
    Given I have a Tusch comic file whose setting has every season and every time of day
    And I chose Swedish
    When I import that file from my library
    Then its "Tid och plats" shows the seasons "Vår", "Sommar", "Höst" and "Vinter" under "Årstider"
    And the times "Gryning", "Morgon", "Mitt på dagen", "Eftermiddag", "Skymning" and "Natt" under "Tid på dygnet"
