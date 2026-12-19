Feature: Kid-safe pictures, and the AI never writes

  A kids comic's pictures are asked for as kid-safe, a refused picture is explained kindly, and
  the AI never writes the child's words (docs/v2/ux-proposal.md, "Decisions for kids mode").

  Background:
    Given a grown-up set up the OpenAI key and models in Settings

  @REQ-756-1
  Scenario: A kids comic's pictures are asked for as kid-safe
    Given I started a kids comic titled "The Brave Cat" with "Mira" and "Cat"
    When I write "The cat climbs the tall tree to save the kite" as what happens, put "Cat" in the panel and press "Draw my picture"
    Then the panel shows its picture
    And the picture was asked for as a kids picture

  @REQ-756-2
  Scenario: A refused picture asks the child kindly to say it another way
    Given I started a kids comic titled "The Brave Cat" with "Mira" and "Cat"
    When I write "The cat mock-error:refused climbs the tall tree" as what happens, put "Cat" in the panel and press "Draw my picture"
    Then I'm told "The AI couldn't draw that." and "Try saying it a different way."
    And what happens still reads "The cat mock-error:refused climbs the tall tree"

  @REQ-756-3
  Scenario: Making a kids comic never asks the AI to write
    Given I note every request the app sends to make comics
    And I started a kids comic titled "The Brave Cat" with "Mira" and "Cat"
    When I write "The cat climbs the tall tree to save the kite" as what happens, put "Cat" in the panel and press "Draw my picture"
    Then the panel shows its picture
    When I add a new panel
    And I write "The kite flies over the park again" as what happens
    Then the app asked the AI only for pictures
